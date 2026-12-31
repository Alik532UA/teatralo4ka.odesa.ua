import { getAuth } from 'firebase-admin/auth';
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { DEFAULT_NA_THRESHOLD, type GroupKind, type LessonsPerWeek } from '#lib/ratings/core';
import { db, rebuildLoginRoster, requireAdmin, writeAudit } from '../lib/auth.ts';
import { computeFinalYear, recomputeSemesterCell, subjectKindFromCell, type StoredSemesterCell } from '../lib/cells.ts';
import { ADMIN_CALLABLE_OPTS, getPinPepper, PIN_PEPPER } from '../lib/env.ts';
import { generatePin, generateSalt, hashPin } from '../lib/pin.ts';
import { recomputeGroupReaders, recomputeTeacherReaders } from '../lib/readers.ts';
import { runBackupSnapshot } from '../scheduled/backup.ts';

export const adminIssuePins = onCall(
	{
		...ADMIN_CALLABLE_OPTS,
		secrets: process.env.FUNCTIONS_EMULATOR === 'true' ? [] : [PIN_PEPPER]
	},
	async (request) => {
		const admin = requireAdmin(request);
		const raw = (request.data ?? {}) as { teacherIds?: unknown };
		const firestore = db();
		const pepper = getPinPepper();

		let ids: string[];
		if (raw.teacherIds === 'all') {
			const snap = await firestore.collection('teachers').where('active', '==', true).get();
			ids = snap.docs.map((d) => d.id);
		} else if (Array.isArray(raw.teacherIds)) {
			ids = raw.teacherIds.filter((x): x is string => typeof x === 'string' && x.length > 0);
		} else {
			throw new HttpsError('invalid-argument', 'Вкажіть teacherIds або "all"');
		}

		const issued: Array<{ id: string; name: string; pin: string }> = [];
		for (const id of ids) {
			const tSnap = await firestore.collection('teachers').doc(id).get();
			if (!tSnap.exists) continue;
			const pin = generatePin();
			const salt = generateSalt();
			const pinHash = hashPin(pin, salt, pepper);
			const aRef = firestore.collection('teacherAuth').doc(id);
			const aSnap = await aRef.get();
			const nextSv = Number(aSnap.data()?.sv ?? 0) + 1;
			await Promise.all([
				aRef.set({
					pinHash,
					pinSalt: salt,
					pinSetAt: Timestamp.now(),
					sv: nextSv,
					active: true
				}),
				tSnap.ref.update({ hasPin: true, active: true, updatedAt: Timestamp.now() }),
				firestore.collection('loginAttempts').doc(id).set({ fails: 0, lastFailAt: null, lockedUntil: null })
			]);
			try {
				await getAuth().revokeRefreshTokens(`t_${id}`);
			} catch {
				// Користувача могло ще не бути в Auth (новий викладач)
			}
			issued.push({ id, name: String(tSnap.data()?.displayName ?? id), pin });
		}

		await rebuildLoginRoster();
		// Увага: PIN НЕ записується в журнал! (SEC-12)
		await writeAudit({
			actorType: 'admin',
			actorId: admin.uid,
			action: raw.teacherIds === 'all' ? 'pin.resetAll' : 'pin.issue',
			after: { count: issued.length, teacherIds: issued.map((x) => x.id) }
		});
		return { issued };
	}
);

export const adminSetTeacher = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as {
		teacherId?: string;
		create?: boolean;
		patch?: { displayName?: string; shortName?: string; subjects?: string[]; active?: boolean };
	};
	const teacherId = typeof raw.teacherId === 'string' ? raw.teacherId.trim() : '';
	if (!teacherId) throw new HttpsError('invalid-argument', 'Вкажіть teacherId');
	const firestore = db();
	const ref = firestore.collection('teachers').doc(teacherId);
	const patch = raw.patch ?? {};

	if (raw.create) {
		await ref.set({
			id: teacherId,
			displayName: patch.displayName ?? teacherId,
			shortName: patch.shortName ?? patch.displayName ?? teacherId,
			subjects: Array.isArray(patch.subjects) ? patch.subjects : [],
			active: patch.active ?? true,
			hasPin: false,
			profileConfirmedAt: null,
			createdAt: Timestamp.now(),
			updatedAt: Timestamp.now()
		});
	} else {
		const update: Record<string, unknown> = { updatedAt: Timestamp.now() };
		if (patch.displayName !== undefined) update.displayName = patch.displayName;
		if (patch.shortName !== undefined) update.shortName = patch.shortName;
		if (patch.subjects !== undefined) update.subjects = patch.subjects;
		if (patch.active !== undefined) update.active = patch.active;
		await ref.update(update);
	}

	if (patch.active === false) {
		const aRef = firestore.collection('teacherAuth').doc(teacherId);
		const aSnap = await aRef.get();
		await aRef.set({ ...(aSnap.data() ?? {}), active: false, sv: Number(aSnap.data()?.sv ?? 0) + 1 }, { merge: true });
		try {
			await getAuth().revokeRefreshTokens(`t_${teacherId}`);
		} catch {
			// Ігноруємо відсутній Auth-запис
		}
		await recomputeTeacherReaders(firestore, teacherId);
	} else if (patch.active === true) {
		await firestore.collection('teacherAuth').doc(teacherId).set({ active: true }, { merge: true });
		await recomputeTeacherReaders(firestore, teacherId);
	}

	await rebuildLoginRoster();
	await writeAudit({
		actorType: 'admin',
		actorId: admin.uid,
		action: raw.create ? 'teacher.create' : 'teacher.update',
		after: { teacherId, active: patch.active, subjectsCount: patch.subjects?.length }
	});
	return { ok: true };
});

export const adminSetAssignment = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as {
		teacherId?: string;
		groupId?: string;
		yearId?: string;
		subjectKey?: string;
		status?: 'active' | 'pending' | 'rejected' | 'delete';
	};
	if (!raw.teacherId || !raw.groupId || !raw.subjectKey || !raw.status) {
		throw new HttpsError('invalid-argument', 'Неповні дані призначення');
	}
	const yearId = raw.yearId ?? raw.groupId.split('_')[0] ?? '2026-2027';
	const id = `${raw.teacherId}_${raw.groupId}_${raw.subjectKey}`;
	const firestore = db();
	const ref = firestore.collection('assignments').doc(id);

	if (raw.status === 'delete') {
		await ref.delete();
	} else {
		await ref.set(
			{
				teacherId: raw.teacherId,
				groupId: raw.groupId,
				yearId,
				subjectKey: raw.subjectKey,
				kind: raw.subjectKey.startsWith('slot:') ? 'slot' : 'subject',
				status: raw.status,
				createdBy: 'admin',
				createdAt: Timestamp.now()
			},
			{ merge: true }
		);
	}
	await recomputeGroupReaders(firestore, raw.groupId);
	await writeAudit({
		actorType: 'admin',
		actorId: admin.uid,
		action: 'assignment.set',
		groupId: raw.groupId,
		subjectKey: raw.subjectKey,
		after: { teacherId: raw.teacherId, status: raw.status }
	});
	return { ok: true };
});

export const adminResolveConflict = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as {
		conflictId?: string;
		decision?: 'keepActive' | 'both' | 'replace' | 'reject';
		winnerTeacherId?: string;
		note?: string;
	};
	if (!raw.conflictId || !raw.decision) {
		throw new HttpsError('invalid-argument', 'Вкажіть conflictId і decision');
	}
	const firestore = db();
	const cRef = firestore.collection('conflicts').doc(raw.conflictId);
	const cSnap = await cRef.get();
	if (!cSnap.exists) throw new HttpsError('not-found', 'Суперечність не знайдено');
	const conflict = cSnap.data() ?? {};
	const claimants: Array<{ teacherId: string; name: string; cellId: string; state: string }> = Array.isArray(conflict.claimants)
		? conflict.claimants
		: [];

	let activeTeacherId: string | null = null;
	let activeTeacherName: string | null = null;
	const updatedClaimants = claimants.map((cl, idx) => {
		let nextState = cl.state;
		if (raw.decision === 'both') {
			nextState = 'active';
			if (idx === 0) {
				activeTeacherId = cl.teacherId;
				activeTeacherName = cl.name;
			}
		} else if (raw.decision === 'keepActive') {
			nextState = cl.state === 'active' ? 'active' : 'rejected';
			if (nextState === 'active') {
				activeTeacherId = cl.teacherId;
				activeTeacherName = cl.name;
			}
		} else if (raw.decision === 'replace') {
			nextState = cl.teacherId === raw.winnerTeacherId ? 'active' : 'rejected';
			if (nextState === 'active') {
				activeTeacherId = cl.teacherId;
				activeTeacherName = cl.name;
			}
		} else if (raw.decision === 'reject') {
			nextState = cl.teacherId === raw.winnerTeacherId ? 'rejected' : cl.state;
			if (nextState === 'active') {
				activeTeacherId = cl.teacherId;
				activeTeacherName = cl.name;
			}
		}
		return { ...cl, state: nextState };
	});

	const batch = firestore.batch();
	updatedClaimants.forEach((cl, idx) => {
		batch.update(firestore.collection('cells').doc(cl.cellId), {
			slotState: cl.state,
			slotIndex: raw.decision === 'both' ? idx + 1 : 1,
			updatedAt: Timestamp.now()
		});
	});
	batch.update(cRef, {
		claimants: updatedClaimants,
		state: 'resolved',
		resolution: {
			by: `admin:${admin.uid}`,
			at: Timestamp.now(),
			decision: raw.decision,
			note: String(raw.note ?? '')
		}
	});
	batch.update(firestore.collection('slotStatus').doc(raw.conflictId), {
		hasConflict: false,
		activeTeacherId,
		activeTeacherName,
		filled: updatedClaimants.some((c) => c.state === 'active'),
		claimants: updatedClaimants.filter((c) => c.state !== 'rejected').length
	});
	await batch.commit();
	await recomputeGroupReaders(firestore, String(conflict.groupId));
	await writeAudit({
		actorType: 'admin',
		actorId: admin.uid,
		action: 'slot.resolve',
		groupId: String(conflict.groupId),
		studentId: String(conflict.studentId),
		subjectKey: String(conflict.slot),
		after: { decision: raw.decision, note: raw.note ?? '' }
	});
	return { ok: true };
});

export const adminFreezeSemester = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { yearId?: string; semester?: 1 | 2; frozen?: boolean };
	if (!raw.yearId || (raw.semester !== 1 && raw.semester !== 2)) {
		throw new HttpsError('invalid-argument', 'Вкажіть yearId і semester');
	}
	await db().collection('years').doc(raw.yearId).update({
		[`semesters.${raw.semester}.frozen`]: Boolean(raw.frozen)
	});
	await writeAudit({
		actorType: 'admin',
		actorId: admin.uid,
		action: 'year.freeze',
		after: { yearId: raw.yearId, semester: raw.semester, frozen: Boolean(raw.frozen) }
	});
	return { ok: true };
});

export const adminRevokeSessions = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { teacherId?: string };
	const firestore = db();
	let ids: string[] = [];
	if (raw.teacherId === 'all') {
		const snap = await firestore.collection('teacherAuth').get();
		ids = snap.docs.map((d) => d.id);
	} else if (raw.teacherId) {
		ids = [raw.teacherId];
	}
	for (const id of ids) {
		const ref = firestore.collection('teacherAuth').doc(id);
		const snap = await ref.get();
		await ref.set({ sv: Number(snap.data()?.sv ?? 0) + 1 }, { merge: true });
		try {
			await getAuth().revokeRefreshTokens(`t_${id}`);
		} catch {
			// Ігноруємо відсутній запис Auth
		}
	}
	await writeAudit({
		actorType: 'admin',
		actorId: admin.uid,
		action: 'session.revoke',
		after: { scope: raw.teacherId, count: ids.length }
	});
	return { ok: true, count: ids.length };
});

export const adminUnlockTeacher = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const teacherId = String((request.data as { teacherId?: string } | undefined)?.teacherId ?? '');
	if (!teacherId) throw new HttpsError('invalid-argument', 'Вкажіть teacherId');
	await db().collection('loginAttempts').doc(teacherId).set({ fails: 0, lastFailAt: null, lockedUntil: null });
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'login.unlock', after: { teacherId } });
	return { ok: true };
});

export const adminRecalculate = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { yearId?: string; groupId?: string; dryRun?: boolean };
	const yearId = raw.yearId ?? '2026-2027';
	const dryRun = raw.dryRun !== false;
	const firestore = db();

	const yearSnap = await firestore.collection('years').doc(yearId).get();
	const naThreshold = Number(yearSnap.data()?.naThreshold ?? DEFAULT_NA_THRESHOLD);
	const groupsSnap = raw.groupId
		? await firestore.collection('groups').where('id', '==', raw.groupId).get()
		: await firestore.collection('groups').where('yearId', '==', yearId).get();
	const groupMap = new Map(groupsSnap.docs.map((d) => [d.id, d.data()]));

	const cellsQuery = raw.groupId
		? firestore.collection('cells').where('groupId', '==', raw.groupId)
		: firestore.collection('cells').where('yearId', '==', yearId);
	const cellsSnap = await cellsQuery.get();

	const diffs: Array<{ cellId: string; groupId: string; subjectKey: string; sem: 1 | 2; before: unknown; after: unknown }> = [];
	const updates: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }> = [];

	for (const doc of cellsSnap.docs) {
		const c = doc.data();
		const g = groupMap.get(String(c.groupId));
		const groupKind: GroupKind = g?.kind === 'E' ? 'E' : 'T';
		const subjectKind = subjectKindFromCell(c);
		const lpw: LessonsPerWeek = c.lessonsPerWeek === 1 || c.lessonsPerWeek === 3 ? c.lessonsPerWeek : 2;
		const s1Prev = (c.s1 as StoredSemesterCell | null) ?? null;
		const s2Prev = (c.s2 as StoredSemesterCell | null) ?? null;
		const s1 = s1Prev ? recomputeSemesterCell(s1Prev, { groupKind, subjectKind, subjectKey: String(c.subjectKey), semester: 1, lessonsPerWeek: lpw, naThreshold }) : null;
		const s2 = s2Prev ? recomputeSemesterCell(s2Prev, { groupKind, subjectKind, subjectKey: String(c.subjectKey), semester: 2, lessonsPerWeek: lpw, naThreshold }) : null;
		let changed = false;
		if (s1 && JSON.stringify(s1.result) !== JSON.stringify(s1Prev?.result)) {
			diffs.push({ cellId: doc.id, groupId: String(c.groupId), subjectKey: String(c.subjectKey), sem: 1, before: s1Prev?.result, after: s1.result });
			changed = true;
		}
		if (s2 && JSON.stringify(s2.result) !== JSON.stringify(s2Prev?.result)) {
			diffs.push({ cellId: doc.id, groupId: String(c.groupId), subjectKey: String(c.subjectKey), sem: 2, before: s2Prev?.result, after: s2.result });
			changed = true;
		}
		if (changed) {
			updates.push({ ref: doc.ref, data: { s1, s2, final: computeFinalYear(s1, s2), updatedAt: Timestamp.now() } });
		}
	}

	if (!dryRun && updates.length > 0) {
		for (let i = 0; i < updates.length; i += 400) {
			const batch = firestore.batch();
			for (const u of updates.slice(i, i + 400)) batch.update(u.ref, u.data);
			await batch.commit();
		}
		await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'recalc', after: { yearId, groupId: raw.groupId ?? null, changed: updates.length } });
	}
	return { dryRun, totalCells: cellsSnap.size, changedCount: diffs.length, diffs: diffs.slice(0, 200) };
});

export const adminUpdateSettings = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { target?: 'year' | 'cards' | 'ui'; yearId?: string; patch?: Record<string, unknown> };
	const firestore = db();
	if (raw.target === 'year' && raw.yearId && raw.patch) {
		await firestore.collection('years').doc(raw.yearId).set(raw.patch, { merge: true });
	} else if (raw.target === 'cards' && raw.patch) {
		await firestore.collection('settings').doc('cards').set(raw.patch, { merge: true });
	} else if (raw.target === 'ui' && raw.patch) {
		await firestore.collection('settings').doc('ui').set(raw.patch, { merge: true });
	} else {
		throw new HttpsError('invalid-argument', 'Невірні дані налаштувань');
	}
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'settings.update', after: { target: raw.target } });
	return { ok: true };
});

export const adminManageGroup = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { group?: Record<string, unknown>; generateCells?: boolean };
	if (!raw.group || typeof raw.group.id !== 'string') {
		throw new HttpsError('invalid-argument', 'Вкажіть group.id');
	}
	const g = raw.group;
	const groupId = String(g.id);
	const firestore = db();
	await firestore.collection('groups').doc(groupId).set(g, { merge: true });
	if (raw.generateCells && Array.isArray(g.subjects)) {
		const enrollSnap = await firestore.collection('enrollments').where('groupId', '==', groupId).get();
		const yearId = String(g.yearId ?? groupId.split('_')[0]);
		const batch = firestore.batch();
		for (const eDoc of enrollSnap.docs) {
			const sid = String(eDoc.data().studentId);
			for (const subj of g.subjects as Array<{ key: string; lessonsPerWeek: number }>) {
				const cellId = `${yearId}_${sid}_${subj.key}`;
				const cRef = firestore.collection('cells').doc(cellId);
				const cSnap = await cRef.get();
				if (!cSnap.exists) {
					batch.set(cRef, {
						id: cellId,
						yearId,
						groupId,
						studentId: sid,
						subjectKey: subj.key,
						kind: 'subject',
						lessonsPerWeek: subj.lessonsPerWeek,
						readers: [],
						writers: [],
						s1: null,
						s2: null,
						final: { year: null },
						tv: 'v1',
						calcV: 1,
						updatedAt: Timestamp.now(),
						updatedBy: `admin:${admin.uid}`
					});
				}
			}
		}
		await batch.commit();
	}
	await recomputeGroupReaders(firestore, groupId);
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'group.save', groupId });
	return { ok: true };
});

export const adminManageStudent = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as {
		yearId?: string;
		groupId?: string;
		studentId?: string;
		last?: string;
		first?: string;
		no?: number;
		status?: 'active' | 'left';
	};
	if (!raw.groupId || !raw.studentId) throw new HttpsError('invalid-argument', 'Вкажіть groupId і studentId');
	const yearId = raw.yearId ?? raw.groupId.split('_')[0] ?? '2026-2027';
	const firestore = db();
	const displayName = `${raw.last ?? ''} ${raw.first ?? ''}`.trim();
	const groupSnap = await firestore.collection('groups').doc(raw.groupId).get();
	const group = groupSnap.data() ?? {};

	await firestore.collection('students').doc(raw.studentId).set(
		{ id: raw.studentId, last: raw.last ?? '', first: raw.first ?? '', createdAt: Timestamp.now() },
		{ merge: true }
	);
	await firestore.collection('enrollments').doc(`${yearId}_${raw.studentId}`).set(
		{
			yearId,
			studentId: raw.studentId,
			groupId: raw.groupId,
			no: Number(raw.no ?? 1),
			displayName: displayName || raw.studentId,
			status: raw.status ?? 'active',
			slotsConfirmedNone: false,
			readers: Array.isArray(group.readers) ? group.readers : []
		},
		{ merge: true }
	);
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'student.save', groupId: raw.groupId, studentId: raw.studentId });
	return { ok: true };
});

export const adminTriggerBackup = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const result = await runBackupSnapshot('manual');
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'backup.manual', after: result });
	return result;
});
