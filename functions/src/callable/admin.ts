import { getAuth } from 'firebase-admin/auth';
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { DEFAULT_NA_THRESHOLD, type GroupKind, type LessonsPerWeek } from '#lib/ratings/core';
import {
	cardsSettingsPatchSchema,
	groupUpsertSchema,
	teacherPatchSchema,
	uiSettingsPatchSchema,
	yearSettingsPatchSchema
} from '../lib/adminSchemas.ts';
import { assertSafeDocId, db, rebuildLoginRoster, requireAdmin, writeAudit } from '../lib/auth.ts';
import {
	computeFinalYear,
	recomputeSemesterCell,
	sameSemesterResult,
	subjectKindFromCell,
	type StoredSemesterCell
} from '../lib/cells.ts';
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
			ids = raw.teacherIds.map((x) => assertSafeDocId(x, 'teacherId'));
		} else {
			throw new HttpsError('invalid-argument', 'Вкажіть teacherIds або "all"');
		}

		const issued: Array<{ id: string; name: string; pin: string }> = [];
		for (const id of ids) {
			const tRef = firestore.collection('teachers').doc(id);
			const aRef = firestore.collection('teacherAuth').doc(id);
			const attRef = firestore.collection('loginAttempts').doc(id);
			const pin = generatePin();
			const salt = generateSalt();
			const pinHash = hashPin(pin, salt, pepper);

			const teacherName = await firestore.runTransaction(async (tx) => {
				const [tSnap, aSnap] = await Promise.all([tx.get(tRef), tx.get(aRef)]);
				if (!tSnap.exists) return null;
				const nextSv = Number(aSnap.data()?.sv ?? 0) + 1;
				tx.set(aRef, {
					pinHash,
					pinSalt: salt,
					pinSetAt: Timestamp.now(),
					sv: nextSv,
					active: true
				});
				tx.update(tRef, { hasPin: true, active: true, updatedAt: Timestamp.now() });
				tx.set(attRef, { fails: 0, lastFailAt: null, lockedUntil: null });
				return String(tSnap.data()?.displayName ?? id);
			});

			if (teacherName === null) continue;
			try {
				await getAuth().revokeRefreshTokens(`t_${id}`);
			} catch {
				// Користувача могло ще не бути в Auth (новий викладач)
			}
			issued.push({ id, name: teacherName, pin });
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
		teacherId?: unknown;
		create?: boolean;
		patch?: unknown;
	};
	const teacherId = assertSafeDocId(raw.teacherId, 'teacherId');
	const patchParsed = teacherPatchSchema.safeParse(raw.patch ?? {});
	if (!patchParsed.success) {
		throw new HttpsError('invalid-argument', 'Невірний формат даних викладача');
	}
	const patch = patchParsed.data;
	const firestore = db();
	const ref = firestore.collection('teachers').doc(teacherId);

	if (raw.create) {
		const existing = await ref.get();
		if (existing.exists) {
			throw new HttpsError('already-exists', `Викладач із ID ${teacherId} уже існує`);
		}
		await ref.set({
			id: teacherId,
			displayName: patch.displayName ?? teacherId,
			shortName: patch.shortName ?? patch.displayName ?? teacherId,
			subjects: patch.subjects ?? [],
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
		await firestore.runTransaction(async (tx) => {
			const aSnap = await tx.get(aRef);
			tx.set(aRef, { active: false, sv: Number(aSnap.data()?.sv ?? 0) + 1 }, { merge: true });
		});
		try {
			await getAuth().revokeRefreshTokens(`t_${teacherId}`);
		} catch {
			// Ігноруємо відсутній Auth-запис
		}
		await recomputeTeacherReaders(firestore, teacherId);
	} else if (patch.active === true) {
		const aRef = firestore.collection('teacherAuth').doc(teacherId);
		const aSnap = await aRef.get();
		if (aSnap.exists && aSnap.data()?.pinHash) {
			await aRef.update({ active: true });
		}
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
		teacherId?: unknown;
		groupId?: unknown;
		yearId?: unknown;
		subjectKey?: unknown;
		status?: unknown;
	};
	const teacherId = assertSafeDocId(raw.teacherId, 'teacherId');
	const groupId = assertSafeDocId(raw.groupId, 'groupId');
	const subjectKey = assertSafeDocId(raw.subjectKey, 'subjectKey');
	const status = raw.status;
	if (status !== 'active' && status !== 'pending' && status !== 'rejected' && status !== 'delete') {
		throw new HttpsError('invalid-argument', 'Невірний статус призначення');
	}
	const yearId = raw.yearId === undefined ? groupId.split('_')[0] || '2026-2027' : assertSafeDocId(raw.yearId, 'yearId');
	const id = `${teacherId}_${groupId}_${subjectKey}`;
	const firestore = db();
	const ref = firestore.collection('assignments').doc(id);

	if (status === 'delete') {
		await ref.delete();
	} else {
		await ref.set(
			{
				teacherId,
				groupId,
				yearId,
				subjectKey,
				kind: subjectKey.startsWith('slot:') ? 'slot' : 'subject',
				status,
				createdBy: 'admin',
				createdAt: Timestamp.now()
			},
			{ merge: true }
		);
	}
	await recomputeGroupReaders(firestore, groupId);
	await writeAudit({
		actorType: 'admin',
		actorId: admin.uid,
		action: 'assignment.set',
		groupId,
		subjectKey,
		after: { teacherId, status }
	});
	return { ok: true };
});

export const adminResolveConflict = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as {
		conflictId?: unknown;
		decision?: unknown;
		targetTeacherId?: unknown;
		winnerTeacherId?: unknown;
		note?: unknown;
	};
	const conflictId = assertSafeDocId(raw.conflictId, 'conflictId');
	const decision = raw.decision;
	if (decision !== 'keepActive' && decision !== 'both' && decision !== 'replace' && decision !== 'reject') {
		throw new HttpsError('invalid-argument', 'Невірне рішення для суперечності');
	}
	// `targetTeacherId` — канонічна назва; `winnerTeacherId` лишається для зворотної сумісності.
	const targetRaw = raw.targetTeacherId ?? raw.winnerTeacherId;
	const targetTeacherId =
		typeof targetRaw === 'string' && targetRaw.trim() ? assertSafeDocId(targetRaw, 'targetTeacherId') : undefined;
	const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 500) : '';

	const firestore = db();
	const cRef = firestore.collection('conflicts').doc(conflictId);
	const cSnap = await cRef.get();
	if (!cSnap.exists) throw new HttpsError('not-found', 'Суперечність не знайдено');
	const conflict = cSnap.data() ?? {};
	if (conflict.state !== 'open') {
		throw new HttpsError('failed-precondition', 'Суперечність уже вирішено');
	}
	const claimants: Array<{ teacherId: string; name: string; cellId: string; state: string }> = Array.isArray(conflict.claimants)
		? conflict.claimants
		: [];

	if ((decision === 'replace' || decision === 'reject') && (!targetTeacherId || !claimants.some((c) => c.teacherId === targetTeacherId))) {
		throw new HttpsError('invalid-argument', 'Вказаного викладача немає серед претендентів');
	}

	let activeTeacherId: string | null = null;
	let activeTeacherName: string | null = null;
	const updatedClaimants = claimants.map((cl, idx) => {
		let nextState: string;
		if (decision === 'both') {
			nextState = 'active';
			if (idx === 0) {
				activeTeacherId = cl.teacherId;
				activeTeacherName = cl.name;
			}
		} else if (decision === 'keepActive') {
			nextState = cl.state === 'active' ? 'active' : 'rejected';
			if (nextState === 'active') {
				activeTeacherId = cl.teacherId;
				activeTeacherName = cl.name;
			}
		} else if (decision === 'replace') {
			nextState = cl.teacherId === targetTeacherId ? 'active' : 'rejected';
			if (nextState === 'active') {
				activeTeacherId = cl.teacherId;
				activeTeacherName = cl.name;
			}
		} else {
			nextState = cl.teacherId === targetTeacherId ? 'rejected' : cl.state;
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
			slotIndex: decision === 'both' ? idx + 1 : 1,
			updatedAt: Timestamp.now()
		});
	});
	batch.update(cRef, {
		claimants: updatedClaimants,
		state: 'resolved',
		resolution: {
			by: `admin:${admin.uid}`,
			at: Timestamp.now(),
			decision,
			note
		}
	});
	batch.update(firestore.collection('slotStatus').doc(conflictId), {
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
		after: { decision, targetTeacherId: targetTeacherId ?? null, note }
	});
	return { ok: true };
});

export const adminFreezeSemester = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { yearId?: unknown; semester?: unknown; frozen?: unknown };
	const yearId = assertSafeDocId(raw.yearId, 'yearId');
	if (raw.semester !== 1 && raw.semester !== 2) {
		throw new HttpsError('invalid-argument', 'Вкажіть semester (1 або 2)');
	}
	await db().collection('years').doc(yearId).update({
		[`semesters.${raw.semester}.frozen`]: Boolean(raw.frozen)
	});
	await writeAudit({
		actorType: 'admin',
		actorId: admin.uid,
		action: 'year.freeze',
		after: { yearId, semester: raw.semester, frozen: Boolean(raw.frozen) }
	});
	return { ok: true };
});

export const adminRevokeSessions = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { teacherId?: unknown };
	const firestore = db();
	let ids: string[];
	if (raw.teacherId === 'all') {
		const snap = await firestore.collection('teacherAuth').get();
		ids = snap.docs.map((d) => d.id);
	} else {
		ids = [assertSafeDocId(raw.teacherId, 'teacherId')];
	}
	for (const id of ids) {
		const ref = firestore.collection('teacherAuth').doc(id);
		await firestore.runTransaction(async (tx) => {
			const snap = await tx.get(ref);
			tx.set(ref, { sv: Number(snap.data()?.sv ?? 0) + 1 }, { merge: true });
		});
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
		after: { scope: raw.teacherId === 'all' ? 'all' : ids[0], count: ids.length }
	});
	return { ok: true, count: ids.length };
});

export const adminUnlockTeacher = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const teacherId = assertSafeDocId((request.data as { teacherId?: unknown } | undefined)?.teacherId, 'teacherId');
	await db().collection('loginAttempts').doc(teacherId).set({ fails: 0, lastFailAt: null, lockedUntil: null });
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'login.unlock', after: { teacherId } });
	return { ok: true };
});

export const adminRecalculate = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { yearId?: unknown; groupId?: unknown; dryRun?: unknown };
	const yearId = raw.yearId === undefined ? '2026-2027' : assertSafeDocId(raw.yearId, 'yearId');
	const groupId = raw.groupId === undefined || raw.groupId === '' ? undefined : assertSafeDocId(raw.groupId, 'groupId');
	const dryRun = raw.dryRun !== false;
	const firestore = db();

	const yearSnap = await firestore.collection('years').doc(yearId).get();
	const naThreshold = Number(yearSnap.data()?.naThreshold ?? DEFAULT_NA_THRESHOLD);

	const groupMap = new Map<string, FirebaseFirestore.DocumentData>();
	if (groupId) {
		const single = await firestore.collection('groups').doc(groupId).get();
		if (single.exists) groupMap.set(single.id, single.data() ?? {});
	} else {
		const groupsSnap = await firestore.collection('groups').where('yearId', '==', yearId).get();
		for (const d of groupsSnap.docs) groupMap.set(d.id, d.data());
	}

	const cellsQuery = groupId
		? firestore.collection('cells').where('groupId', '==', groupId)
		: firestore.collection('cells').where('yearId', '==', yearId);
	const cellsSnap = await cellsQuery.get();

	const diffs: Array<{ cellId: string; groupId: string; subjectKey: string; sem: 1 | 2; before: unknown; after: unknown }> = [];
	const updates: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }> = [];

	for (const doc of cellsSnap.docs) {
		const c = doc.data();
		const g = groupMap.get(String(c.groupId));
		if (!g) continue;
		const groupKind: GroupKind = g.kind === 'E' ? 'E' : 'T';
		const subjectKind = subjectKindFromCell(c);
		const lpw: LessonsPerWeek = c.lessonsPerWeek === 1 || c.lessonsPerWeek === 3 ? c.lessonsPerWeek : 2;
		const s1Prev = (c.s1 as StoredSemesterCell | null) ?? null;
		const s2Prev = (c.s2 as StoredSemesterCell | null) ?? null;
		const s1 = s1Prev
			? recomputeSemesterCell(s1Prev, { groupKind, subjectKind, subjectKey: String(c.subjectKey), semester: 1, lessonsPerWeek: lpw, naThreshold })
			: null;
		const s2 = s2Prev
			? recomputeSemesterCell(s2Prev, { groupKind, subjectKind, subjectKey: String(c.subjectKey), semester: 2, lessonsPerWeek: lpw, naThreshold })
			: null;
		let changed = false;
		if (s1 && !sameSemesterResult(s1.result, s1Prev?.result)) {
			diffs.push({ cellId: doc.id, groupId: String(c.groupId), subjectKey: String(c.subjectKey), sem: 1, before: s1Prev?.result, after: s1.result });
			changed = true;
		}
		if (s2 && !sameSemesterResult(s2.result, s2Prev?.result)) {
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
		await writeAudit({
			actorType: 'admin',
			actorId: admin.uid,
			action: 'recalc',
			after: { yearId, groupId: groupId ?? null, changed: updates.length }
		});
	}
	return { dryRun, totalCells: cellsSnap.size, changedCount: diffs.length, diffs: diffs.slice(0, 200) };
});

export const adminUpdateSettings = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { target?: unknown; yearId?: unknown; patch?: unknown };
	const firestore = db();
	if (raw.target === 'year') {
		const yearId = assertSafeDocId(raw.yearId, 'yearId');
		const parsed = yearSettingsPatchSchema.safeParse(raw.patch);
		if (!parsed.success) throw new HttpsError('invalid-argument', 'Невірний формат налаштувань року');
		await firestore.collection('years').doc(yearId).set(parsed.data, { merge: true });
	} else if (raw.target === 'cards') {
		const parsed = cardsSettingsPatchSchema.safeParse(raw.patch);
		if (!parsed.success) throw new HttpsError('invalid-argument', 'Невірний формат налаштувань табеля');
		await firestore.collection('settings').doc('cards').set(parsed.data, { merge: true });
	} else if (raw.target === 'ui') {
		const parsed = uiSettingsPatchSchema.safeParse(raw.patch);
		if (!parsed.success) throw new HttpsError('invalid-argument', 'Невірний формат налаштувань UI');
		await firestore.collection('settings').doc('ui').set(parsed.data, { merge: true });
	} else {
		throw new HttpsError('invalid-argument', 'Невірні дані налаштувань');
	}
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'settings.update', after: { target: raw.target } });
	return { ok: true };
});

export const adminManageGroup = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as { group?: unknown; generateCells?: boolean };
	const parsed = groupUpsertSchema.safeParse(raw.group);
	if (!parsed.success) {
		throw new HttpsError('invalid-argument', 'Невірний формат даних групи');
	}
	const g = parsed.data;
	const groupId = g.id;
	const firestore = db();
	await firestore.collection('groups').doc(groupId).set(g, { merge: true });

	if (raw.generateCells && Array.isArray(g.subjects) && g.subjects.length > 0) {
		const [enrollSnap, existingCellsSnap] = await Promise.all([
			firestore.collection('enrollments').where('groupId', '==', groupId).get(),
			firestore.collection('cells').where('groupId', '==', groupId).select().get()
		]);
		const existingIds = new Set(existingCellsSnap.docs.map((d) => d.id));
		const yearId = g.yearId ?? groupId.split('_')[0] ?? '2026-2027';

		const toCreate: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }> = [];
		for (const eDoc of enrollSnap.docs) {
			const sid = String(eDoc.data().studentId);
			for (const subj of g.subjects) {
				const cellId = `${yearId}_${sid}_${subj.key}`;
				if (existingIds.has(cellId)) continue;
				toCreate.push({
					ref: firestore.collection('cells').doc(cellId),
					data: {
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
					}
				});
			}
		}

		for (let i = 0; i < toCreate.length; i += 400) {
			const batch = firestore.batch();
			for (const item of toCreate.slice(i, i + 400)) {
				batch.set(item.ref, item.data);
			}
			await batch.commit();
		}
		const activeCount = enrollSnap.docs.filter((d) => d.data().status !== 'left').length;
		await firestore.collection('groups').doc(groupId).update({ studentCount: activeCount });
	}
	await recomputeGroupReaders(firestore, groupId);
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'group.save', groupId });
	return { ok: true };
});

export const adminManageStudent = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const raw = (request.data ?? {}) as {
		yearId?: unknown;
		groupId?: unknown;
		studentId?: unknown;
		last?: unknown;
		first?: unknown;
		no?: unknown;
		status?: unknown;
	};
	const groupId = assertSafeDocId(raw.groupId, 'groupId');
	const studentId = assertSafeDocId(raw.studentId, 'studentId');
	const yearId = raw.yearId === undefined ? groupId.split('_')[0] || '2026-2027' : assertSafeDocId(raw.yearId, 'yearId');
	const last = typeof raw.last === 'string' ? raw.last.trim().slice(0, 80) : '';
	const first = typeof raw.first === 'string' ? raw.first.trim().slice(0, 80) : '';
	const no = Number.isInteger(raw.no) && Number(raw.no) >= 1 && Number(raw.no) <= 500 ? Number(raw.no) : 1;
	const status = raw.status === 'left' ? 'left' : 'active';

	const firestore = db();
	const displayName = `${last} ${first}`.trim();
	const groupRef = firestore.collection('groups').doc(groupId);
	const groupSnap = await groupRef.get();
	if (!groupSnap.exists) throw new HttpsError('not-found', 'Групу не знайдено');
	const group = groupSnap.data() ?? {};

	const stuRef = firestore.collection('students').doc(studentId);
	const stuSnap = await stuRef.get();
	await stuRef.set(
		{
			id: studentId,
			last,
			first,
			...(stuSnap.exists ? { updatedAt: Timestamp.now() } : { createdAt: Timestamp.now() })
		},
		{ merge: true }
	);
	await firestore.collection('enrollments').doc(`${yearId}_${studentId}`).set(
		{
			yearId,
			studentId,
			groupId,
			no,
			displayName: displayName || studentId,
			status,
			slotsConfirmedNone: false,
			readers: Array.isArray(group.readers) ? group.readers : []
		},
		{ merge: true }
	);
	const groupEnrolls = await firestore
		.collection('enrollments')
		.where('groupId', '==', groupId)
		.where('status', '==', 'active')
		.select()
		.get();
	await groupRef.update({ studentCount: groupEnrolls.size });
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'student.save', groupId, studentId });
	return { ok: true };
});

export const adminTriggerBackup = onCall(ADMIN_CALLABLE_OPTS, async (request) => {
	const admin = requireAdmin(request);
	const result = await runBackupSnapshot('manual');
	await writeAudit({ actorType: 'admin', actorId: admin.uid, action: 'backup.manual', after: result });
	return result;
});
