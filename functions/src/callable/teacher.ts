import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { columnsFor, DEFAULT_NA_THRESHOLD, type GroupKind, type LessonsPerWeek, type Semester, type SlotType } from '#lib/ratings/core';
import { applyChangesPayloadSchema, lessonsPerWeekSchema, slotTypeSchema } from '#lib/ratings/schemas';
import { assertSafeDocId, buildAuditDoc, db, requireTeacher, requireTeacherOrAdmin, writeAudit } from '../lib/auth.ts';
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
import { clampClientTimestamp } from '../lib/security.ts';

const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_CALLS = 60;
const VALID_SLOT_KEYS = new Set(['slot:indSpeech', 'slot:elective']);

/**
 * Легкий довідник кодів груп і предметів для екрану вибору груп (`ChooseGroupsView`).
 * Не містить оцінок, імен учнів або списків `readers`.
 */
export const listGroupCodes = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	await requireTeacherOrAdmin(request);
	const raw = (request.data ?? {}) as { yearId?: unknown };
	const yearId = raw.yearId === undefined ? '2026-2027' : assertSafeDocId(raw.yearId, 'yearId');
	const snap = await db().collection('groups').where('yearId', '==', yearId).get();
	const groups = snap.docs
		.map((d) => {
			const g = d.data();
			return {
				id: d.id,
				yearId: String(g.yearId ?? yearId),
				code: String(g.code ?? d.id),
				kind: g.kind === 'E' ? 'E' : 'T',
				subjects: Array.isArray(g.subjects)
					? g.subjects.map((s: Record<string, unknown>) => ({
							key: String(s.key ?? ''),
							lessonsPerWeek: s.lessonsPerWeek === 1 || s.lessonsPerWeek === 3 ? s.lessonsPerWeek : 2,
							order: Number(s.order ?? 0)
						}))
					: []
			};
		})
		.sort((a, b) => a.code.localeCompare(b.code, 'uk'));
	return { groups };
});

export const setMyGroups = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacher(request);
	const payload = (request.data ?? {}) as {
		yearId?: unknown;
		selections?: Array<{ groupId?: unknown; subjectKey?: unknown }>;
	};
	const yearId = payload.yearId === undefined ? '2026-2027' : assertSafeDocId(payload.yearId, 'yearId');
	const selections = Array.isArray(payload.selections) ? payload.selections : [];
	if (selections.length > 200) {
		throw new HttpsError('invalid-argument', 'Забагато призначень');
	}

	const firestore = db();
	const validSelections: Array<{ groupId: string; subjectKey: string }> = [];
	const groupIdsToCheck = new Set<string>();
	for (const s of selections) {
		const groupId = assertSafeDocId(s?.groupId, 'groupId');
		const subjectKey = assertSafeDocId(s?.subjectKey, 'subjectKey');
		validSelections.push({ groupId, subjectKey });
		groupIdsToCheck.add(groupId);
	}

	// Перевіряємо, що всі обрані групи існують у цьому навчальному році, а subjectKey дозволений.
	const groupSnaps = await Promise.all(
		[...groupIdsToCheck].map((gid) => firestore.collection('groups').doc(gid).get())
	);
	const groupSubjects = new Map<string, Set<string>>();
	for (const snap of groupSnaps) {
		if (!snap.exists) {
			throw new HttpsError('not-found', `Групу ${snap.id} не знайдено`);
		}
		const data = snap.data() ?? {};
		if (String(data.yearId ?? '') !== yearId) {
			throw new HttpsError('invalid-argument', `Група ${snap.id} належить іншому навчальному року`);
		}
		const keys = new Set<string>(
			Array.isArray(data.subjects) ? data.subjects.map((subj: Record<string, unknown>) => String(subj.key ?? '')) : []
		);
		groupSubjects.set(snap.id, keys);
	}

	for (const sel of validSelections) {
		if (!VALID_SLOT_KEYS.has(sel.subjectKey) && !groupSubjects.get(sel.groupId)?.has(sel.subjectKey)) {
			throw new HttpsError('invalid-argument', `Предмет ${sel.subjectKey} відсутній у групі ${sel.groupId}`);
		}
	}

	const existingSnap = await firestore
		.collection('assignments')
		.where('teacherId', '==', caller.tid)
		.where('yearId', '==', yearId)
		.get();

	const wanted = new Map<string, { groupId: string; subjectKey: string }>();
	for (const s of validSelections) {
		const id = `${caller.tid}_${s.groupId}_${s.subjectKey}`;
		wanted.set(id, s);
	}

	const touchedGroups = new Set<string>();
	const ignoredRejected: string[] = [];
	const ops: Array<{ type: 'delete'; ref: FirebaseFirestore.DocumentReference } | { type: 'set'; ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }> = [];

	for (const doc of existingSnap.docs) {
		const data = doc.data();
		if (!wanted.has(doc.id)) {
			// Викладач зняв галочку лише для своїх pending/teacher-створених призначень.
			if (data.createdBy === 'teacher' && data.status !== 'rejected') {
				ops.push({ type: 'delete', ref: doc.ref });
				touchedGroups.add(String(data.groupId));
			}
		} else {
			if (data.status === 'rejected') {
				ignoredRejected.push(`${String(data.groupId)}|${String(data.subjectKey)}`);
			}
			wanted.delete(doc.id);
		}
	}

	for (const [id, sel] of wanted.entries()) {
		const isSlot = sel.subjectKey.startsWith('slot:');
		ops.push({
			type: 'set',
			ref: firestore.collection('assignments').doc(id),
			data: {
				teacherId: caller.tid,
				groupId: sel.groupId,
				yearId,
				subjectKey: sel.subjectKey,
				kind: isSlot ? 'slot' : 'subject',
				status: 'pending',
				createdBy: 'teacher',
				createdAt: Timestamp.now()
			}
		});
		touchedGroups.add(sel.groupId);
	}

	for (let i = 0; i < ops.length; i += 400) {
		const batch = firestore.batch();
		for (const op of ops.slice(i, i + 400)) {
			if (op.type === 'delete') batch.delete(op.ref);
			else batch.set(op.ref, op.data);
		}
		await batch.commit();
	}
	for (const groupId of touchedGroups) {
		await recomputeGroupReaders(firestore, groupId);
	}
	await writeAudit({
		actorType: 'teacher',
		actorId: caller.tid,
		action: 'assignment.selfSet',
		after: { count: validSelections.length, groups: [...touchedGroups], ignoredRejected: ignoredRejected.length }
	});
	return { ok: true, groups: [...touchedGroups], ignoredRejected };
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

	const { opId: rawOpId, changes } = parsed.data;
	const opId = assertSafeDocId(rawOpId, 'opId');
	const actorKey = caller.role === 'admin' ? `admin:${caller.uid}` : caller.tid;
	const firestore = db();
	const opRef = firestore.collection('ops').doc(opId);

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

	// Групуємо зміни за cellId і виконуємо весь пакет разом з ops/{opId} в ОДНІЙ транзакції
	// для справжньої атомарності та ідемпотентності під час паралельних ретраїв.
	const byCell = new Map<string, typeof changes>();
	for (const ch of changes) {
		const safeCellId = assertSafeDocId(ch.cellId, 'cellId');
		const list = byCell.get(safeCellId) ?? [];
		list.push({ ...ch, cellId: safeCellId });
		byCell.set(safeCellId, list);
	}

	const txOutcome = await firestore.runTransaction(async (tx) => {
		const opSnap = await tx.get(opRef);
		if (opSnap.exists) {
			const existingActor = String(opSnap.data()?.actorId ?? '');
			if (existingActor !== actorKey) {
				throw new HttpsError('permission-denied', 'opId належить іншому користувачеві');
			}
			return { replayed: true as const, response: opSnap.data()?.response as { results: ChangeOutcome[]; serverTime: number } };
		}

		const cellIds = [...byCell.keys()];
		const cellSnaps = await Promise.all(cellIds.map((id) => tx.get(firestore.collection('cells').doc(id))));
		const cellMap = new Map(cellSnaps.map((s) => [s.id, s]));

		const groupIds = new Set<string>();
		const yearIds = new Set<string>();
		for (const s of cellSnaps) {
			if (!s.exists) continue;
			const d = s.data() ?? {};
			if (typeof d.groupId === 'string') groupIds.add(d.groupId);
			if (typeof d.yearId === 'string') yearIds.add(d.yearId);
		}

		const [groupSnaps, yearSnaps] = await Promise.all([
			Promise.all([...groupIds].map((id) => tx.get(firestore.collection('groups').doc(id)))),
			Promise.all([...yearIds].map((id) => tx.get(firestore.collection('years').doc(id))))
		]);
		const groupCache = new Map(groupSnaps.map((s) => [s.id, s.data() ?? {}]));
		const yearCache = new Map(yearSnaps.map((s) => [s.id, s.data() ?? {}]));

		const results: ChangeOutcome[] = [];
		const localAudit: Array<Record<string, unknown>> = [];
		const pendingWrites: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }> = [];
		const serverNowMs = Date.now();

		for (const [cellId, cellChanges] of byCell.entries()) {
			const cellSnap = cellMap.get(cellId);
			if (!cellSnap || !cellSnap.exists) {
				for (const ch of cellChanges) {
					results.push({ cellId, sem: ch.sem, field: ch.field, status: 'invalid' });
				}
				continue;
			}
			const cell = cellSnap.data() ?? {};
			const writers: string[] = Array.isArray(cell.writers) ? cell.writers : [];
			if (caller.role === 'teacher' && (!writers.includes(caller.tid) || cell.slotState === 'rejected')) {
				for (const ch of cellChanges) {
					results.push({ cellId, sem: ch.sem, field: ch.field, status: 'forbidden' });
				}
				continue;
			}

			const group = groupCache.get(String(cell.groupId)) ?? {};
			const year = yearCache.get(String(cell.yearId)) ?? {};
			const groupKind: GroupKind = group.kind === 'E' ? 'E' : 'T';
			const subjectKind = subjectKindFromCell(cell);
			const lpw: LessonsPerWeek = cell.lessonsPerWeek === 1 || cell.lessonsPerWeek === 3 ? cell.lessonsPerWeek : 2;
			const naThreshold = Number(year.naThreshold ?? DEFAULT_NA_THRESHOLD);

			let s1 = (cell.s1 as StoredSemesterCell | null) ?? null;
			let s2 = (cell.s2 as StoredSemesterCell | null) ?? null;
			let mutated = false;

			for (const ch of cellChanges) {
				const frozen = Boolean(year.semesters?.[String(ch.sem)]?.frozen);
				if (frozen && caller.role === 'teacher') {
					results.push({ cellId, sem: ch.sem, field: ch.field, status: 'frozen' });
					continue;
				}
				const { effectiveTs, clamped } = clampClientTimestamp(ch.t, serverNowMs);
				const clampMeta = clamped ? { clockClamped: true, rawClientT: ch.t } : {};

				const semKey = ch.sem === 1 ? 's1' : 's2';
				const currentSem: StoredSemesterCell = (ch.sem === 1 ? s1 : s2)
					? { ...((ch.sem === 1 ? s1 : s2) as StoredSemesterCell) }
					: { na: false, result: { state: 'INCOMPLETE', inputsCount: 0 } };

				if (ch.field === 'na') {
					if (!('na' in ch.value)) {
						results.push({ cellId, sem: ch.sem, field: 'na', status: 'invalid' });
						continue;
					}
					if (currentSem.naUpdatedAt !== undefined && effectiveTs < currentSem.naUpdatedAt) {
						results.push({ cellId, sem: ch.sem, field: 'na', status: 'stale', value: currentSem.na });
						continue;
					}
					const prevNa = currentSem.na;
					currentSem.na = ch.value.na;
					currentSem.naUpdatedAt = effectiveTs;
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
					localAudit.push({ cellId, sem: ch.sem, field: 'na', before: prevNa, after: ch.value.na, ...clampMeta });
					results.push({ cellId, sem: ch.sem, field: 'na', status: 'ok', value: updated.result });
					continue;
				}

				const allowedCols = columnsFor({
					groupKind,
					subjectKind,
					subjectKey: String(cell.subjectKey),
					semester: ch.sem as Semester
				});
				if (!allowedCols.includes(ch.field)) {
					results.push({ cellId, sem: ch.sem, field: ch.field, status: 'invalid' });
					continue;
				}

				const existingField = currentSem[ch.field];
				if (existingField && effectiveTs < existingField.t) {
					results.push({ cellId, sem: ch.sem, field: ch.field, status: 'stale', value: existingField });
					continue;
				}

				const before = existingField ?? null;
				if ('clear' in ch.value) {
					delete currentSem[ch.field];
				} else if ('kind' in ch.value) {
					if (!isValidFieldForInput(ch.field, ch.value)) {
						results.push({ cellId, sem: ch.sem, field: ch.field, status: 'invalid' });
						continue;
					}
					const stored = stripFieldUndefined(ch.value, effectiveTs);
					if (stored) currentSem[ch.field] = stored;
					else delete currentSem[ch.field];
				} else {
					results.push({ cellId, sem: ch.sem, field: ch.field, status: 'invalid' });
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
				localAudit.push({ cellId, sem: ch.sem, field: ch.field, before, after: updated[ch.field] ?? null, ...clampMeta });
				results.push({ cellId, sem: ch.sem, field: ch.field, status: 'ok', value: updated.result });
			}

			if (mutated) {
				pendingWrites.push({
					ref: cellSnap.ref,
					data: {
						s1,
						s2,
						final: computeFinalYear(s1, s2),
						updatedAt: Timestamp.now(),
						updatedBy: actorKey
					}
				});
			}
		}

		for (const w of pendingWrites) {
			tx.update(w.ref, w.data);
		}

		const response = { results, serverTime: serverNowMs };
		tx.set(opRef, {
			opId,
			actorId: actorKey,
			response,
			at: Timestamp.now(),
			expireAt: Timestamp.fromMillis(serverNowMs + 14 * 24 * 60 * 60 * 1000)
		});

		// F-11: аудит усередині тієї самої транзакції, що й зміна оцінок.
		const rejected = results.filter((r) => r.status === 'forbidden' || r.status === 'invalid' || r.status === 'frozen');
		const actorId = caller.role === 'admin' ? caller.uid : caller.tid;
		if (localAudit.length > 0) {
			tx.set(
				firestore.collection('audit').doc(),
				buildAuditDoc({
					actorType: caller.role,
					actorId,
					action: 'cell.change',
					opId,
					after: localAudit
				})
			);
		}
		if (rejected.length > 0) {
			tx.set(
				firestore.collection('audit').doc(),
				buildAuditDoc({
					actorType: caller.role,
					actorId,
					action: 'change.rejected',
					opId,
					after: rejected.map((r) => ({ cellId: r.cellId, status: r.status }))
				})
			);
		}
		return { replayed: false as const, response };
	});

	if (txOutcome.replayed) {
		return txOutcome.response;
	}

	return txOutcome.response;
});

export const claimSlot = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacher(request);
	const raw = (request.data ?? {}) as { studentId?: unknown; slot?: unknown; yearId?: unknown; title?: unknown };
	const studentId = assertSafeDocId(raw.studentId, 'studentId');
	const slotParsed = slotTypeSchema.safeParse(raw.slot);
	const yearId = raw.yearId === undefined ? '2026-2027' : assertSafeDocId(raw.yearId, 'yearId');
	const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 60) : undefined;

	if (!slotParsed.success) {
		throw new HttpsError('invalid-argument', 'Невірні дані слоту');
	}
	const slot: SlotType = slotParsed.data;
	const firestore = db();

	const enrollRef = firestore.collection('enrollments').doc(`${yearId}_${studentId}`);
	const teacherSnap = await firestore.collection('teachers').doc(caller.tid).get();
	const teacherShortName = String(teacherSnap.data()?.shortName ?? caller.tid);

	const cellId = `${yearId}_${studentId}_${slot}_${caller.tid}`;
	const slotStatusId = `${yearId}_${studentId}_${slot}`;
	const conflictId = `${yearId}_${studentId}_${slot}`;

	const result = await firestore.runTransaction(async (tx) => {
		const enrollSnap = await tx.get(enrollRef);
		if (!enrollSnap.exists) throw new HttpsError('not-found', 'Учня не знайдено');
		const enrollData = enrollSnap.data() ?? {};
		if (String(enrollData.yearId ?? yearId) !== yearId) {
			throw new HttpsError('invalid-argument', 'Учень не належить до вказаного року');
		}
		if (enrollData.status === 'left') {
			throw new HttpsError('failed-precondition', 'Учень уже вибув із групи');
		}
		const groupId = assertSafeDocId(enrollData.groupId, 'groupId');
		const groupRef = firestore.collection('groups').doc(groupId);

		const [groupSnap, cellSnap, statusSnap, conflictSnap] = await Promise.all([
			tx.get(groupRef),
			tx.get(firestore.collection('cells').doc(cellId)),
			tx.get(firestore.collection('slotStatus').doc(slotStatusId)),
			tx.get(firestore.collection('conflicts').doc(conflictId))
		]);
		if (!groupSnap.exists) throw new HttpsError('not-found', 'Групу не знайдено');
		const group = groupSnap.data() ?? {};
		const slotsCfg = group.slots as Record<string, unknown> | undefined;
		if (slotsCfg && slotsCfg[slot] === false) {
			throw new HttpsError('failed-precondition', 'Цей слот вимкнено для групи');
		}
		const masters: string[] = Array.isArray(group.masterTeacherIds) ? group.masterTeacherIds : [];
		const groupReaders: string[] = Array.isArray(group.readers) ? group.readers : [];
		const slotAssignSnap = await tx.get(
			firestore.collection('assignments').doc(`${caller.tid}_${groupId}_slot:${slot}`)
		);
		const hasGroupAccess =
			groupReaders.includes(caller.tid) ||
			masters.includes(caller.tid) ||
			(slotAssignSnap.exists && slotAssignSnap.data()?.status !== 'rejected');
		if (!hasGroupAccess) {
			throw new HttpsError('permission-denied', 'Ви не прикріплені до цієї групи');
		}

		if (cellSnap.exists) {
			const existingState = cellSnap.data()?.slotState ?? 'active';
			if (existingState === 'rejected') {
				throw new HttpsError('failed-precondition', 'Вашу заявку на цей слот раніше відхилив адміністратор');
			}
			return { groupId, cellId, slotState: existingState, conflict: false };
		}

		const status = statusSnap.data();
		const statusReaders: string[] = Array.isArray(status?.readers) ? status.readers : [];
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

		tx.set(firestore.collection('slotStatus').doc(slotStatusId), {
			yearId,
			groupId,
			studentId,
			slot,
			filled: true,
			activeTeacherId: alreadyClaimed ? status?.activeTeacherId : caller.tid,
			activeTeacherName: alreadyClaimed ? status?.activeTeacherName : teacherShortName,
			claimants: Number(status?.claimants ?? 0) + 1,
			hasConflict: alreadyClaimed,
			readers: [...new Set([...groupReaders, ...statusReaders, caller.tid])]
		});

		// F-07: для pending-заявки НЕ відкриваємо читання всієї групи, лише картку учня.
		if (!alreadyClaimed) {
			tx.update(groupRef, { readers: FieldValue.arrayUnion(caller.tid) });
		}
		tx.update(enrollRef, { readers: FieldValue.arrayUnion(caller.tid) });

		if (alreadyClaimed) {
			const existingConflict = conflictSnap.data();
			const existingClaimants =
				existingConflict?.state === 'open' && Array.isArray(existingConflict.claimants)
					? (existingConflict.claimants as Array<Record<string, unknown>>)
					: Array.isArray(existingConflict?.claimants)
						? (existingConflict.claimants as Array<Record<string, unknown>>).filter((c) => c.state !== 'rejected')
						: [];
			const prevClaimants: Array<Record<string, unknown>> =
				existingClaimants.length > 0
					? existingClaimants
					: [
							{
								teacherId: status?.activeTeacherId,
								name: status?.activeTeacherName,
								cellId: `${yearId}_${studentId}_${slot}_${status?.activeTeacherId}`,
								state: 'active',
								since: Timestamp.now()
							}
						];
			const withoutSelf = prevClaimants.filter((c) => c.teacherId !== caller.tid);
			tx.set(firestore.collection('conflicts').doc(conflictId), {
				id: conflictId,
				yearId,
				groupId,
				studentId,
				slot,
				claimants: [
					...withoutSelf,
					{ teacherId: caller.tid, name: teacherShortName, cellId, state: 'pending', since: Timestamp.now() }
				],
				state: 'open'
			});
		}

		return { groupId, cellId, slotState, conflict: alreadyClaimed };
	});

	await writeAudit({
		actorType: 'teacher',
		actorId: caller.tid,
		action: 'slot.claim',
		groupId: result.groupId,
		studentId,
		subjectKey: slot,
		after: { cellId: result.cellId, slotState: result.slotState, conflict: result.conflict }
	});
	return { cellId: result.cellId, slotState: result.slotState, conflict: result.conflict };
});

export const setLessonsPerWeek = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacherOrAdmin(request);
	const raw = (request.data ?? {}) as { groupId?: unknown; subjectKey?: unknown; value?: unknown };
	const groupId = assertSafeDocId(raw.groupId, 'groupId');
	const subjectKey = assertSafeDocId(raw.subjectKey, 'subjectKey');
	const valueParsed = lessonsPerWeekSchema.safeParse(raw.value);
	if (!valueParsed.success) {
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
	const rawSubjects = Array.isArray(group.subjects) ? (group.subjects as Array<Record<string, unknown>>) : [];
	if (!rawSubjects.some((s) => s.key === subjectKey)) {
		throw new HttpsError('invalid-argument', 'Предмет відсутній у групі');
	}
	const yearSnap = await firestore.collection('years').doc(String(group.yearId)).get();
	const naThreshold = Number(yearSnap.data()?.naThreshold ?? DEFAULT_NA_THRESHOLD);
	const groupKind: GroupKind = group.kind === 'E' ? 'E' : 'T';

	const subjects = rawSubjects.map((s) => (s.key === subjectKey ? { ...s, lessonsPerWeek: lpw } : s));
	await groupRef.update({ subjects });

	const cellsSnap = await firestore
		.collection('cells')
		.where('groupId', '==', groupId)
		.where('subjectKey', '==', subjectKey)
		.get();

	for (let i = 0; i < cellsSnap.docs.length; i += 400) {
		const batch = firestore.batch();
		for (const doc of cellsSnap.docs.slice(i, i + 400)) {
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
	}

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
	const studentId = assertSafeDocId(raw.studentId, 'studentId');
	const yearId = raw.yearId === undefined ? '2026-2027' : assertSafeDocId(raw.yearId, 'yearId');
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
	const groupId = assertSafeDocId(raw.groupId, 'groupId');
	const studentId = raw.studentId === undefined ? undefined : assertSafeDocId(raw.studentId, 'studentId');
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
