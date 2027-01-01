import type { Firestore } from 'firebase-admin/firestore';

function uniq(list: string[]): string[] {
	return [...new Set(list.filter(Boolean))];
}

/**
 * Перерахунок `readers` та `writers` для однієї групи (03 §5).
 *
 * Інваріанти:
 * - cells.readers (subject) = assignments(active/pending) за предметом ∪ masterTeacherIds
 * - cells.readers (slot) = {cell.teacherId} (лише активний) ∪ masterTeacherIds
 * - cells.writers (subject) = assignments(active/pending) за предметом
 * - cells.writers (slot) = {cell.teacherId} (лише активний)
 * - enrollments/groups/slotStatus.readers = усі прикріплені викладачі групи ∪ masterTeacherIds
 */
export async function recomputeGroupReaders(firestore: Firestore, groupId: string): Promise<void> {
	const groupRef = firestore.collection('groups').doc(groupId);
	const groupSnap = await groupRef.get();
	if (!groupSnap.exists) return;
	const group = groupSnap.data() ?? {};
	const masters: string[] = Array.isArray(group.masterTeacherIds) ? group.masterTeacherIds : [];

	// Активні викладачі (щоб відключений не лишався у readers)
	const activeAuthSnap = await firestore.collection('teacherAuth').where('active', '==', true).get();
	const activeIds = new Set(activeAuthSnap.docs.map((d) => d.id));
	const activeMasters = masters.filter((id) => activeIds.has(id));

	const assignSnap = await firestore
		.collection('assignments')
		.where('groupId', '==', groupId)
		.get();

	const bySubject = new Map<string, string[]>();
	const groupTeachers: string[] = [];

	for (const doc of assignSnap.docs) {
		const data = doc.data();
		const status = String(data.status ?? '');
		if (status !== 'active' && status !== 'pending') continue;
		const tId = String(data.teacherId ?? '');
		if (!activeIds.has(tId)) continue;
		groupTeachers.push(tId);
		const key = String(data.subjectKey ?? '');
		if (!key.startsWith('slot:')) {
			const list = bySubject.get(key) ?? [];
			list.push(tId);
			bySubject.set(key, list);
		}
	}

	const [enrollSnap, slotSnap, cellSnap] = await Promise.all([
		firestore.collection('enrollments').where('groupId', '==', groupId).get(),
		firestore.collection('slotStatus').where('groupId', '==', groupId).get(),
		firestore.collection('cells').where('groupId', '==', groupId).get()
	]);

	// Лише активні власники слотів отримують доступ до групи через слот-клітинку (F-07).
	for (const doc of cellSnap.docs) {
		const c = doc.data();
		if (c.kind === 'slot' && c.slotState === 'active' && typeof c.teacherId === 'string' && activeIds.has(c.teacherId)) {
			groupTeachers.push(c.teacherId);
		}
	}

	const allGroupReaders = uniq([...activeMasters, ...groupTeachers]);

	const writes: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }> = [];
	writes.push({ ref: groupRef, data: { readers: allGroupReaders } });

	for (const doc of enrollSnap.docs) {
		writes.push({ ref: doc.ref, data: { readers: allGroupReaders } });
	}
	for (const doc of slotSnap.docs) {
		writes.push({ ref: doc.ref, data: { readers: allGroupReaders } });
	}
	for (const doc of cellSnap.docs) {
		const c = doc.data();
		if (c.kind === 'slot') {
			const owner =
				c.slotState !== 'rejected' && typeof c.teacherId === 'string' && activeIds.has(c.teacherId)
					? [c.teacherId]
					: [];
			writes.push({
				ref: doc.ref,
				data: {
					readers: uniq([...owner, ...activeMasters]),
					writers: owner
				}
			});
		} else {
			const subjWriters = uniq(bySubject.get(String(c.subjectKey ?? '')) ?? []);
			writes.push({
				ref: doc.ref,
				data: {
					readers: uniq([...subjWriters, ...activeMasters]),
					writers: subjWriters
				}
			});
		}
	}

	// Запис пакетами ≤ 400 (ліміт Firestore batch — 500).
	for (let i = 0; i < writes.length; i += 400) {
		const batch = firestore.batch();
		for (const w of writes.slice(i, i + 400)) {
			batch.update(w.ref, w.data);
		}
		await batch.commit();
	}
}

/** Перерахунок readers для всіх груп, у яких згадано викладача. */
export async function recomputeTeacherReaders(firestore: Firestore, teacherId: string): Promise<void> {
	await recomputeReadersForTeachers(firestore, [teacherId]);
}

/**
 * Те саме для багатьох викладачів, кожна група — один раз. Потрібне й після
 * видачі PIN: доступ мають лише викладачі з `teacherAuth`, тож призначення,
 * зроблені ДО першого PIN, самі в `readers` не потрапляють.
 */
export async function recomputeReadersForTeachers(firestore: Firestore, teacherIds: string[]): Promise<void> {
	const groupIds = new Set<string>();
	for (const teacherId of teacherIds) {
		const [assignSnap, readerSnap, masterSnap] = await Promise.all([
			firestore.collection('assignments').where('teacherId', '==', teacherId).get(),
			firestore.collection('groups').where('readers', 'array-contains', teacherId).get(),
			firestore.collection('groups').where('masterTeacherIds', 'array-contains', teacherId).get()
		]);
		for (const d of assignSnap.docs) {
			const g = d.data().groupId;
			if (typeof g === 'string') groupIds.add(g);
		}
		for (const d of [...readerSnap.docs, ...masterSnap.docs]) groupIds.add(d.id);
	}
	for (const groupId of groupIds) {
		await recomputeGroupReaders(firestore, groupId);
	}
}
