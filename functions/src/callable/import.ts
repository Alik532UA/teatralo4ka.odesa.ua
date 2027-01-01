import { Timestamp, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { parseImportFile } from '../../../src/lib/ratings/import/format.ts';
import {
	planImport,
	type ExistingData,
	type ImportPlan,
	type ImportReport
} from '../../../src/lib/ratings/import/plan.ts';
import { db, rebuildLoginRoster, requireAdmin, writeAudit } from '../lib/auth.ts';
import { ADMIN_CALLABLE_OPTS } from '../lib/env.ts';
import { recomputeGroupReaders } from '../lib/readers.ts';

/** Скільки рядків переліку повертати в перегляд: цілої школи досить, безмежності не треба. */
const MAX_LINES = 1500;

async function loadExisting(firestore: Firestore, yearId: string): Promise<ExistingData> {
	const ofYear = (name: string) => firestore.collection(name).where('yearId', '==', yearId);
	const [year, cards, ui, subjects, teachers, groups, enrollments, assignments, cells] = await Promise.all([
		firestore.collection('years').doc(yearId).get(),
		firestore.collection('settings').doc('cards').get(),
		firestore.collection('settings').doc('ui').get(),
		firestore.collection('subjects').get(),
		firestore.collection('teachers').get(),
		ofYear('groups').get(),
		ofYear('enrollments').get(),
		ofYear('assignments').get(),
		ofYear('cells').select().get()
	]);
	const rows = <T>(snap: FirebaseFirestore.QuerySnapshot) => snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
	return {
		yearExists: year.exists,
		cardsExists: cards.exists,
		uiExists: ui.exists,
		subjects: subjects.docs.map((d) => ({ ...d.data(), key: d.id }) as ExistingData['subjects'][number]),
		// Один неповний документ у базі не має валити імпорт цілої школи.
		teachers: rows<ExistingData['teachers'][number]>(teachers).map((t) => ({ ...t, displayName: t.displayName ?? t.id })),
		groups: rows<ExistingData['groups'][number]>(groups).map((g) => ({ ...g, code: g.code ?? g.id })),
		enrollments: enrollments.docs.map((d) => {
			const e = d.data() as ExistingData['enrollments'][number];
			return { ...e, displayName: e.displayName ?? '' };
		}),
		assignments: assignments.docs.map((d) => d.data() as ExistingData['assignments'][number]),
		cellIds: cells.docs.map((d) => d.id)
	};
}

type Write = (batch: FirebaseFirestore.WriteBatch) => void;

async function commitInBatches(firestore: Firestore, writes: Write[]): Promise<void> {
	for (let i = 0; i < writes.length; i += 400) {
		const batch = firestore.batch();
		for (const write of writes.slice(i, i + 400)) write(batch);
		await batch.commit();
	}
}

async function applyPlan(firestore: Firestore, plan: ImportPlan, existing: ExistingData, adminUid: string): Promise<void> {
	const { ops, yearId } = plan;
	const now = Timestamp.now();
	const writes: Write[] = [];
	const ref = (collection: string, id: string): DocumentReference => firestore.collection(collection).doc(id);

	if (ops.year) {
		const data = ops.year;
		writes.push((b) => b.create(ref('years', yearId), data));
	}
	if (ops.cards) {
		const data = ops.cards;
		writes.push((b) => b.create(ref('settings', 'cards'), data));
	}
	if (ops.ui) {
		const data = ops.ui;
		writes.push((b) => b.create(ref('settings', 'ui'), data));
	}
	const knownSubjects = new Set(existing.subjects.map((s) => s.key));
	for (const s of ops.subjects) {
		// Назву в табелі (`cardTitle`) могли підправити вручну — наявну не чіпаємо.
		const { cardTitle, ...rest } = s;
		writes.push((b) => b.set(ref('subjects', s.key), knownSubjects.has(s.key) ? rest : { ...rest, cardTitle }, { merge: true }));
	}
	for (const t of ops.teachers) {
		const { id, create, ...patch } = t;
		if (create) {
			writes.push((b) =>
				b.create(ref('teachers', id), {
					id,
					...patch,
					active: true,
					hasPin: false,
					profileConfirmedAt: null,
					createdAt: now,
					updatedAt: now
				})
			);
		} else writes.push((b) => b.update(ref('teachers', id), { ...patch, updatedAt: now }));
	}
	for (const g of ops.groups) {
		if (g.create) {
			writes.push((b) => b.create(ref('groups', g.id), { ...g.data, id: g.id, yearId, studentCount: 0, readers: [] }));
		} else writes.push((b) => b.set(ref('groups', g.id), g.data, { merge: true }));
	}
	for (const s of ops.students) {
		writes.push((b) =>
			b.set(
				ref('students', s.studentId),
				{ id: s.studentId, last: s.last, first: s.first, ...(s.create ? { createdAt: now } : { updatedAt: now }) },
				{ merge: true }
			)
		);
		writes.push((b) =>
			b.set(
				ref('enrollments', `${yearId}_${s.studentId}`),
				{
					yearId,
					studentId: s.studentId,
					groupId: s.groupId,
					no: s.no,
					displayName: s.displayName,
					status: s.status,
					...(s.create ? { slotsConfirmedNone: false, readers: [] } : {})
				},
				{ merge: true }
			)
		);
	}
	for (const c of ops.cells) {
		// `create`, а не `set`: наявну клітинку з оцінками не можна затерти навіть у перегонах.
		writes.push((b) =>
			b.create(ref('cells', c.id), {
				id: c.id,
				yearId,
				groupId: c.groupId,
				studentId: c.studentId,
				subjectKey: c.subjectKey,
				kind: 'subject',
				lessonsPerWeek: c.lessonsPerWeek,
				readers: [],
				writers: [],
				s1: null,
				s2: null,
				final: { year: null },
				tv: 'v1',
				calcV: 1,
				updatedAt: now,
				updatedBy: `admin:${adminUid}`
			})
		);
	}
	for (const a of ops.assignments) {
		writes.push((b) =>
			b.set(
				ref('assignments', `${a.teacherId}_${a.groupId}_${a.subjectKey}`),
				{
					teacherId: a.teacherId,
					groupId: a.groupId,
					yearId,
					subjectKey: a.subjectKey,
					kind: a.subjectKey.startsWith('slot:') ? 'slot' : 'subject',
					status: 'active',
					...(a.create ? { createdBy: 'admin', createdAt: now } : {})
				},
				{ merge: true }
			)
		);
	}
	await commitInBatches(firestore, writes);

	for (const groupId of ops.touchedGroupIds) {
		if (ops.studentCounts[groupId] !== undefined) {
			await ref('groups', groupId).update({ studentCount: ops.studentCounts[groupId] });
		}
		await recomputeGroupReaders(firestore, groupId);
	}
	await rebuildLoginRoster();
}

/**
 * Імпорт складу школи з файлу. Без `apply` лише показує, що зміниться;
 * `apply` вимагає відбитка щойно переглянутого плану.
 */
export const adminImport = onCall(
	{ ...ADMIN_CALLABLE_OPTS, memory: '512MiB' as const, timeoutSeconds: 300 },
	async (request): Promise<ImportReport> => {
		const admin = requireAdmin(request);
		const raw = (request.data ?? {}) as { file?: unknown; apply?: boolean; planHash?: unknown };
		const parsed = parseImportFile(raw.file);
		if (!parsed.data) {
			if (raw.apply) throw new HttpsError('invalid-argument', 'Файл не пройшов перевірку');
			return { applied: false, errors: parsed.errors, warnings: [], lines: [], summary: null, hash: '' };
		}
		const firestore = db();
		const existing = await loadExisting(firestore, parsed.data.yearId);
		const plan = planImport(parsed.data, existing);

		if (raw.apply) {
			if (plan.errors.length > 0) throw new HttpsError('failed-precondition', 'У файлі є помилки — запис не виконано');
			if (raw.planHash !== plan.hash) {
				throw new HttpsError('failed-precondition', 'Файл або база змінилися після перегляду. Перегляньте ще раз.');
			}
			await applyPlan(firestore, plan, existing, admin.uid);
			// Імена в журнал не пишемо — лише кількості.
			await writeAudit({
				actorType: 'admin',
				actorId: admin.uid,
				action: 'import.apply',
				after: { yearId: plan.yearId, summary: plan.summary }
			});
		}

		return {
			applied: Boolean(raw.apply),
			errors: plan.errors,
			warnings: plan.warnings.slice(0, MAX_LINES),
			lines: plan.lines.slice(0, MAX_LINES),
			summary: plan.summary,
			hash: plan.hash
		};
	}
);
