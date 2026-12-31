import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { columnsFor, DEFAULT_NA_THRESHOLD, type GroupKind, type LessonsPerWeek, type Semester, type SlotType } from '#lib/ratings/core';
import { applyChangesPayloadSchema, lessonsPerWeekSchema, slotTypeSchema } from '#lib/ratings/schemas';
import { db, requireTeacher, requireTeacherOrAdmin, writeAudit } from '../lib/auth.ts';
import {
	computeFinalYear,
	isValidFieldForInput,
	recomputeSemesterCell,
	stripFieldUndefined,
	subjectKindFromCell,
	type StoredSemesterCell
} from '../lib/cells.ts';
import { TEACHER_CALLABLE_OPTS } from '../lib/env.ts';
import { recomputeGroupReaders } from '../lib/readers.ts';

const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_CALLS = 60;

export const setMyGroups = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacher(request);
	const payload = (request.data ?? {}) as {
		yearId?: string;
		selections?: Array<{ groupId: string; subjectKey: string }>;
	};
	const yearId = typeof payload.yearId === 'string' && payload.yearId ? payload.yearId : '2026-2027';
	const selections = Array.isArray(payload.selections) ? payload.selections : [];
	if (selections.length > 200) {
		throw new HttpsError('invalid-argument', 'Забагато призначень');
	}

	const firestore = db();
	const existingSnap = await firestore
		.collection('assignments')
		.where('teacherId', '==', caller.tid)
		.where('yearId', '==', yearId)
		.get();

	const wanted = new Map<string, { groupId: string; subjectKey: string }>();
	for (const s of selections) {
		if (!s?.groupId || !s?.subjectKey) continue;
		const id = `${caller.tid}_${s.groupId}_${s.subjectKey}`;
		wanted.set(id, s);
	}

	const touchedGroups = new Set<string>();
	const batch = firestore.batch();

	for (const doc of existingSnap.docs) {
		const data = doc.data();
		if (!wanted.has(doc.id)) {
			// Викладач зняв галочку лише для своїх pending/teacher-створених призначень.
			if (data.createdBy === 'teacher' && data.status !== 'rejected') {
				batch.delete(doc.ref);
				touchedGroups.add(String(data.groupId));
			}
		} else {
			wanted.delete(doc.id);
		}
	}

	for (const [id, sel] of wanted.entries()) {
		const isSlot = sel.subjectKey.startsWith('slot:');
		batch.set(firestore.collection('assignments').doc(id), {
			teacherId: caller.tid,
			groupId: sel.groupId,
			yearId,
			subjectKey: sel.subjectKey,
			kind: isSlot ? 'slot' : 'subject',
			status: 'pending',
			createdBy: 'teacher',
			createdAt: Timestamp.now()
		});
		touchedGroups.add(sel.groupId);
	}

	await batch.commit();
	for (const groupId of touchedGroups) {
		await recomputeGroupReaders(firestore, groupId);
	}
	await writeAudit({
		actorType: 'teacher',
		actorId: caller.tid,
		action: 'assignment.selfSet',
		after: { count: selections.length, groups: [...touchedGroups] }
	});
	return { ok: true, groups: [...touchedGroups] };
});

export interface ChangeOutcome {
	cellId: string;
	sem: 1 | 2;
	field: string;
	status: 'ok' | 'stale' | 'forbidden' | 'invalid' | 'frozen';
	value?: unknown;
}

export const applyChanges = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacherOrAdmin(request);
	const parsed = applyChangesPayloadSchema.safeParse(request.data);
	if (!parsed.success) {
		throw new HttpsError('invalid-argument', 'Невірний формат пакету змін');
	}

	const { opId, changes } = parsed.data;
	const firestore = db();
	const opRef = firestore.collection('ops').doc(opId);

	// Ідемпотентність: повторний opId повертає вже збережений результат.
	const opSnap = await opRef.get();
	if (opSnap.exists) {
		return opSnap.data()?.response;
	}

	// М'який rate-limit (60 викликів/хв на викладача).
	if (caller.role === 'teacher') {
		const rlRef = firestore.collection('loginAttempts').doc(`_rl_${caller.tid}`);
		const nowMs = Date.now();
		const allowed = await firestore.runTransaction(async (tx) => {
			const snap = await tx.get(rlRef);
			const d = snap.data() ?? {};
			const winStart = d.windowStart instanceof Timestamp ? d.windowStart.toMillis() : 0;
			const count = nowMs - winStart < RATE_WINDOW_MS ? Number(d.count ?? 0) : 0;
			if (count >= RATE_MAX_CALLS) return false;
			tx.set(rlRef, {
				count: count + 1,
				windowStart: Timestamp.fromMillis(nowMs - winStart < RATE_WINDOW_MS ? winStart : nowMs)
			});
			return true;
		});
		if (!allowed) {
			throw new HttpsError('resource-exhausted', 'Забагато запитів. Зачекайте', { retryAfterMs: 5000 });
		}
	}

	const results: ChangeOutcome[] = [];
	const auditItems: Array<Record<string, unknown>> = [];
	const groupCache = new Map<string, FirebaseFirestore.DocumentData>();
	const yearCache = new Map<string, FirebaseFirestore.DocumentData>();

	// Групуємо зміни за cellId для мінімальної кількості транзакцій.
	const byCell = new Map<string, typeof changes>();
	for (const ch of changes) {
		const list = byCell.get(ch.cellId) ?? [];
		list.push(ch);
		byCell.set(ch.cellId, list);
	}

	for (const [cellId, cellChanges] of byCell.entries()) {
		const cellRef = firestore.collection('cells').doc(cellId);
		const outcomes = await firestore.runTransaction(async (tx) => {
			const cellSnap = await tx.get(cellRef);
			if (!cellSnap.exists) {
				return cellChanges.map((ch) => ({
					cellId,
					sem: ch.sem,
					field: ch.field,
					status: 'invalid' as const
				}));
			}
			const cell = cellSnap.data() ?? {};
			const writers: string[] = Array.isArray(cell.writers) ? cell.writers : [];
			if (caller.role === 'teacher' && (!writers.includes(caller.tid) || cell.slotState === 'rejected')) {
				return cellChanges.map((ch) => ({
					cellId,
					sem: ch.sem,
					field: ch.field,
					status: 'forbidden' as const
				}));
			}

			const groupId = String(cell.groupId);
			let group = groupCache.get(groupId);
			if (!group) {
				const gSnap = await tx.get(firestore.collection('groups').doc(groupId));
				group = gSnap.data() ?? {};
				groupCache.set(groupId, group);
			}
			const yearId = String(cell.yearId);
			let year = yearCache.get(yearId);
			if (!year) {
				const ySnap = await tx.get(firestore.collection('years').doc(yearId));
				year = ySnap.data() ?? {};
				yearCache.set(yearId, year);
			}

			const groupKind: GroupKind = group.kind === 'E' ? 'E' : 'T';
			const subjectKind = subjectKindFromCell(cell);
			const lpw: LessonsPerWeek = cell.lessonsPerWeek === 1 || cell.lessonsPerWeek === 3 ? cell.lessonsPerWeek : 2;
			const naThreshold = Number(year.naThreshold ?? DEFAULT_NA_THRESHOLD);

			let s1 = (cell.s1 as StoredSemesterCell | null) ?? null;
			let s2 = (cell.s2 as StoredSemesterCell | null) ?? null;
			let mutated = false;
			const localOutcomes: ChangeOutcome[] = [];

			for (const ch of cellChanges) {
				const frozen = Boolean(year.semesters?.[String(ch.sem)]?.frozen);
				if (frozen && caller.role === 'teacher') {
					localOutcomes.push({ cellId, sem: ch.sem, field: ch.field, status: 'frozen' });
					continue;
				}

				const semKey = ch.sem === 1 ? 's1' : 's2';
				const currentSem: StoredSemesterCell = (ch.sem === 1 ? s1 : s2)
					? { ...((ch.sem === 1 ? s1 : s2) as StoredSemesterCell) }
					: { na: false, result: { state: 'INCOMPLETE', inputsCount: 0 } };

				if (ch.field === 'na') {
					if (!('na' in ch.value)) {
						localOutcomes.push({ cellId, sem: ch.sem, field: 'na', status: 'invalid' });
						continue;
					}
					const prevNa = currentSem.na;
					currentSem.na = ch.value.na;
					const updated = recomputeSemesterCell(currentSem, {
						groupKind,
						subjectKind,
						subjectKey: String(cell.subjectKey),
						semester: ch.sem as Semester,
						lessonsPerWeek: lpw,
						naThreshold
					});
					if (semKey === 's1') s1 = updated;
					else s2 = updated;
					mutated = true;
					auditItems.push({ cellId, sem: ch.sem, field: 'na', before: prevNa, after: ch.value.na });
					localOutcomes.push({ cellId, sem: ch.sem, field: 'na', status: 'ok', value: updated.result });
					continue;
				}

				const allowedCols = columnsFor({
					groupKind,
					subjectKind,
					subjectKey: String(cell.subjectKey),
					semester: ch.sem as Semester
				});
				if (!allowedCols.includes(ch.field)) {
					localOutcomes.push({ cellId, sem: ch.sem, field: ch.field, status: 'invalid' });
					continue;
				}

				const existingField = currentSem[ch.field];
				if (existingField && ch.t < existingField.t) {
					localOutcomes.push({ cellId, sem: ch.sem, field: ch.field, status: 'stale', value: existingField });
					continue;
				}

				const before = existingField ?? null;
				if ('clear' in ch.value) {
					delete currentSem[ch.field];
				} else if ('kind' in ch.value) {
					if (!isValidFieldForInput(ch.field, ch.value)) {
						localOutcomes.push({ cellId, sem: ch.sem, field: ch.field, status: 'invalid' });
						continue;
					}
					const stored = stripFieldUndefined(ch.value, ch.t);
					if (stored) currentSem[ch.field] = stored;
					else delete currentSem[ch.field];
				} else {
					localOutcomes.push({ cellId, sem: ch.sem, field: ch.field, status: 'invalid' });
					continue;
				}

				const updated = recomputeSemesterCell(currentSem, {
					groupKind,
					subjectKind,
					subjectKey: String(cell.subjectKey),
					semester: ch.sem as Semester,
					lessonsPerWeek: lpw,
					naThreshold
				});
				if (semKey === 's1') s1 = updated;
				else s2 = updated;
				mutated = true;
				auditItems.push({ cellId, sem: ch.sem, field: ch.field, before, after: updated[ch.field] ?? null });
				localOutcomes.push({ cellId, sem: ch.sem, field: ch.field, status: 'ok', value: updated.result });
			}

			if (mutated) {
				tx.update(cellRef, {
					s1,
					s2,
					final: computeFinalYear(s1, s2),
					updatedAt: Timestamp.now(),
					updatedBy: caller.role === 'admin' ? `admin:${caller.uid}` : caller.tid
				});
			}
			return localOutcomes;
		});
		results.push(...outcomes);
	}

	const response = { results, serverTime: Date.now() };
	await opRef.set({
		opId,
		actorId: caller.role === 'admin' ? `admin:${caller.uid}` : caller.tid,
		response,
		at: Timestamp.now(),
		expireAt: Timestamp.fromMillis(Date.now() + 14 * 24 * 60 * 60 * 1000)
	});

	const rejected = results.filter((r) => r.status === 'forbidden' || r.status === 'invalid' || r.status === 'frozen');
	if (auditItems.length > 0) {
		await writeAudit({
			actorType: caller.role,
			actorId: caller.role === 'admin' ? caller.uid : caller.tid,
			action: 'cell.change',
			opId,
			after: auditItems
		});
	}
	if (rejected.length > 0) {
		await writeAudit({
			actorType: caller.role,
			actorId: caller.role === 'admin' ? caller.uid : caller.tid,
			action: 'change.rejected',
			opId,
			after: rejected.map((r) => ({ cellId: r.cellId, status: r.status }))
		});
	}

	return response;
});

export const claimSlot = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacher(request);
	const raw = (request.data ?? {}) as { studentId?: unknown; slot?: unknown; yearId?: unknown; title?: unknown };
	const studentId = typeof raw.studentId === 'string' ? raw.studentId.trim() : '';
	const slotParsed = slotTypeSchema.safeParse(raw.slot);
	const yearId = typeof raw.yearId === 'string' && raw.yearId ? raw.yearId : '2026-2027';
	const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 60) : undefined;

	if (!studentId || !slotParsed.success) {
		throw new HttpsError('invalid-argument', 'Невірні дані слоту');
	}
	const slot: SlotType = slotParsed.data;
	const firestore = db();

	const enrollSnap = await firestore.collection('enrollments').doc(`${yearId}_${studentId}`).get();
	if (!enrollSnap.exists) throw new HttpsError('not-found', 'Учня не знайдено');
	const groupId = String(enrollSnap.data()?.groupId);
	const groupSnap = await firestore.collection('groups').doc(groupId).get();
	const group = groupSnap.data() ?? {};
	const masters: string[] = Array.isArray(group.masterTeacherIds) ? group.masterTeacherIds : [];
	const groupReaders: string[] = Array.isArray(group.readers) ? group.readers : [];

	const teacherSnap = await firestore.collection('teachers').doc(caller.tid).get();
	const teacherShortName = String(teacherSnap.data()?.shortName ?? caller.tid);

	const cellId = `${yearId}_${studentId}_${slot}_${caller.tid}`;
	const slotStatusId = `${yearId}_${studentId}_${slot}`;
	const conflictId = `${yearId}_${studentId}_${slot}`;

	const result = await firestore.runTransaction(async (tx) => {
		const [cellSnap, statusSnap, conflictSnap] = await Promise.all([
			tx.get(firestore.collection('cells').doc(cellId)),
			tx.get(firestore.collection('slotStatus').doc(slotStatusId)),
			tx.get(firestore.collection('conflicts').doc(conflictId))
		]);

		if (cellSnap.exists) {
			return { cellId, slotState: cellSnap.data()?.slotState ?? 'active', conflict: false };
		}

		const status = statusSnap.data();
		const alreadyClaimed = Boolean(status?.filled && status?.activeTeacherId && status.activeTeacherId !== caller.tid);
		const slotState = alreadyClaimed ? 'pending' : 'active';
		const readers = [...new Set([caller.tid, ...masters])];

		tx.set(firestore.collection('cells').doc(cellId), {
			id: cellId,
			yearId,
			groupId,
			studentId,
			subjectKey: slot,
			kind: 'slot',
			slot,
			slotIndex: 1,
			teacherId: caller.tid,
			slotState,
			...(title ? { title } : {}),
			lessonsPerWeek: 1,
			readers,
			writers: [caller.tid],
			s1: null,
			s2: null,
			final: { year: null },
			tv: 'v1',
			calcV: 1,
			updatedAt: Timestamp.now(),
			updatedBy: caller.tid
		});

		const nextClaimants = Number(status?.claimants ?? 0) + 1;
		tx.set(firestore.collection('slotStatus').doc(slotStatusId), {
			yearId,
			groupId,
			studentId,
			slot,
			filled: true,
			activeTeacherId: alreadyClaimed ? status?.activeTeacherId : caller.tid,
			activeTeacherName: alreadyClaimed ? status?.activeTeacherName : teacherShortName,
			claimants: nextClaimants,
			hasConflict: alreadyClaimed,
			readers: [...new Set([...groupReaders, caller.tid])]
		});

		if (alreadyClaimed) {
			const prevClaimants = Array.isArray(conflictSnap.data()?.claimants)
				? conflictSnap.data()?.claimants
				: [
						{
							teacherId: status?.activeTeacherId,
							name: status?.activeTeacherName,
							cellId: `${yearId}_${studentId}_${slot}_${status?.activeTeacherId}`,
							state: 'active',
							since: Timestamp.now()
						}
					];
			tx.set(firestore.collection('conflicts').doc(conflictId), {
				id: conflictId,
				yearId,
				groupId,
				studentId,
				slot,
				claimants: [
					...prevClaimants,
					{ teacherId: caller.tid, name: teacherShortName, cellId, state: 'pending', since: Timestamp.now() }
				],
				state: 'open'
			});
		}

		return { cellId, slotState, conflict: alreadyClaimed };
	});

	await writeAudit({
		actorType: 'teacher',
		actorId: caller.tid,
		action: 'slot.claim',
		groupId,
		studentId,
		subjectKey: slot,
		after: result
	});
	return result;
});

export const setLessonsPerWeek = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacherOrAdmin(request);
	const raw = (request.data ?? {}) as { groupId?: unknown; subjectKey?: unknown; value?: unknown };
	const groupId = typeof raw.groupId === 'string' ? raw.groupId : '';
	const subjectKey = typeof raw.subjectKey === 'string' ? raw.subjectKey : '';
	const valueParsed = lessonsPerWeekSchema.safeParse(raw.value);
	if (!groupId || !subjectKey || !valueParsed.success) {
		throw new HttpsError('invalid-argument', 'Невірні дані');
	}
	const lpw = valueParsed.data;
	const firestore = db();

	if (caller.role === 'teacher') {
		const aSnap = await firestore.collection('assignments').doc(`${caller.tid}_${groupId}_${subjectKey}`).get();
		if (!aSnap.exists || aSnap.data()?.status === 'rejected') {
			throw new HttpsError('permission-denied', 'Немає доступу до предмета');
		}
	}

	const groupRef = firestore.collection('groups').doc(groupId);
	const groupSnap = await groupRef.get();
	if (!groupSnap.exists) throw new HttpsError('not-found', 'Групу не знайдено');
	const group = groupSnap.data() ?? {};
	const yearSnap = await firestore.collection('years').doc(String(group.yearId)).get();
	const naThreshold = Number(yearSnap.data()?.naThreshold ?? DEFAULT_NA_THRESHOLD);
	const groupKind: GroupKind = group.kind === 'E' ? 'E' : 'T';

	const subjects = Array.isArray(group.subjects)
		? group.subjects.map((s: Record<string, unknown>) => (s.key === subjectKey ? { ...s, lessonsPerWeek: lpw } : s))
		: [];
	await groupRef.update({ subjects });

	const cellsSnap = await firestore
		.collection('cells')
		.where('groupId', '==', groupId)
		.where('subjectKey', '==', subjectKey)
		.get();

	const batch = firestore.batch();
	for (const doc of cellsSnap.docs) {
		const c = doc.data();
		const s1 = c.s1
			? recomputeSemesterCell(c.s1 as StoredSemesterCell, {
					groupKind,
					subjectKind: subjectKindFromCell(c),
					subjectKey,
					semester: 1,
					lessonsPerWeek: lpw,
					naThreshold
				})
			: null;
		const s2 = c.s2
			? recomputeSemesterCell(c.s2 as StoredSemesterCell, {
					groupKind,
					subjectKind: subjectKindFromCell(c),
					subjectKey,
					semester: 2,
					lessonsPerWeek: lpw,
					naThreshold
				})
			: null;
		batch.update(doc.ref, {
			lessonsPerWeek: lpw,
			s1,
			s2,
			final: computeFinalYear(s1, s2),
			updatedAt: Timestamp.now()
		});
	}
	await batch.commit();

	await writeAudit({
		actorType: caller.role,
		actorId: caller.role === 'admin' ? caller.uid : caller.tid,
		action: 'recalc',
		groupId,
		subjectKey,
		after: { lessonsPerWeek: lpw, updatedCells: cellsSnap.size }
	});
	return { ok: true, updatedCells: cellsSnap.size };
});

export const confirmNoSlots = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacherOrAdmin(request);
	const raw = (request.data ?? {}) as { studentId?: unknown; yearId?: unknown; value?: unknown };
	const studentId = typeof raw.studentId === 'string' ? raw.studentId : '';
	const yearId = typeof raw.yearId === 'string' && raw.yearId ? raw.yearId : '2026-2027';
	const value = Boolean(raw.value);
	const firestore = db();

	const ref = firestore.collection('enrollments').doc(`${yearId}_${studentId}`);
	const snap = await ref.get();
	if (!snap.exists) throw new HttpsError('not-found', 'Учня не знайдено');
	const groupId = String(snap.data()?.groupId);
	if (caller.role === 'teacher') {
		const gSnap = await firestore.collection('groups').doc(groupId).get();
		const masters: string[] = Array.isArray(gSnap.data()?.masterTeacherIds) ? gSnap.data()?.masterTeacherIds : [];
		if (!masters.includes(caller.tid)) {
			throw new HttpsError('permission-denied', 'Доступно лише майстру курсу');
		}
	}
	await ref.update({ slotsConfirmedNone: value });
	await writeAudit({
		actorType: caller.role,
		actorId: caller.role === 'admin' ? caller.uid : caller.tid,
		action: 'slots.confirmNone',
		groupId,
		studentId,
		after: { value }
	});
	return { ok: true };
});

export const generateCardData = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacherOrAdmin(request);
	const raw = (request.data ?? {}) as { groupId?: unknown; studentId?: unknown; semester?: unknown };
	const groupId = typeof raw.groupId === 'string' ? raw.groupId : '';
	const studentId = typeof raw.studentId === 'string' ? raw.studentId : undefined;
	const sem = raw.semester === 1 || raw.semester === 2 || raw.semester === 'year' ? raw.semester : 1;

	const firestore = db();
	const groupSnap = await firestore.collection('groups').doc(groupId).get();
	if (!groupSnap.exists) throw new HttpsError('not-found', 'Групу не знайдено');
	const group = groupSnap.data() ?? {};

	if (caller.role === 'teacher') {
		const masters: string[] = Array.isArray(group.masterTeacherIds) ? group.masterTeacherIds : [];
		if (!masters.includes(caller.tid)) {
			throw new HttpsError('permission-denied', 'Табелі доступні лише майстру курсу');
		}
	}

	const [settingsSnap, subjectsSnap, teachersSnap, enrollSnap, cellsSnap, conflictsSnap] = await Promise.all([
		firestore.collection('settings').doc('cards').get(),
		firestore.collection('subjects').get(),
		firestore.collection('teachers').get(),
		studentId
			? firestore.collection('enrollments').where('groupId', '==', groupId).where('studentId', '==', studentId).get()
			: firestore.collection('enrollments').where('groupId', '==', groupId).get(),
		studentId
			? firestore.collection('cells').where('groupId', '==', groupId).where('studentId', '==', studentId).get()
			: firestore.collection('cells').where('groupId', '==', groupId).get(),
		firestore.collection('conflicts').where('groupId', '==', groupId).where('state', '==', 'open').get()
	]);

	await writeAudit({
		actorType: caller.role,
		actorId: caller.role === 'admin' ? caller.uid : caller.tid,
		action: 'card.generate',
		groupId,
		...(studentId ? { studentId } : {}),
		after: { semester: sem }
	});

	return {
		group,
		settings: settingsSnap.data() ?? {},
		subjects: subjectsSnap.docs.map((d) => d.data()),
		teachers: teachersSnap.docs.map((d) => ({
			id: d.id,
			displayName: d.data().displayName,
			shortName: d.data().shortName
		})),
		enrollments: enrollSnap.docs.map((d) => d.data()).sort((a, b) => Number(a.no) - Number(b.no)),
		cells: cellsSnap.docs.map((d) => d.data()),
		openConflicts: conflictsSnap.docs.map((d) => ({ studentId: d.data().studentId, slot: d.data().slot }))
	};
});
