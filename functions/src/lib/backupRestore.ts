import type { Firestore } from 'firebase-admin/firestore';

export const BACKUP_COLLECTIONS = [
	'years',
	'settings',
	'subjects',
	'teachers',
	'students',
	'groups',
	'enrollments',
	'assignments',
	'slotStatus',
	'cells',
	'conflicts'
] as const;

export type BackupCollectionName = (typeof BACKUP_COLLECTIONS)[number];
export type BackupPayload = Partial<Record<BackupCollectionName, Array<Record<string, unknown>>>>;

/**
 * Ідемпотентне відновлення бекапу в Firestore (R3-04).
 * `teacherAuth` навмисно НЕ відновлюється (хеші PIN ізольовано).
 */
export async function restoreBackupPayload(
	firestore: Firestore,
	payload: BackupPayload
): Promise<{ restoredCounts: Record<string, number> }> {
	const restoredCounts: Record<string, number> = {};
	for (const name of BACKUP_COLLECTIONS) {
		const docs = payload[name];
		if (!Array.isArray(docs)) continue;
		let written = 0;
		for (let i = 0; i < docs.length; i += 400) {
			const batch = firestore.batch();
			for (const raw of docs.slice(i, i + 400)) {
				const { id, ...data } = raw ?? {};
				if (typeof id !== 'string' || !id) continue;
				batch.set(firestore.collection(name).doc(id), data);
				written += 1;
			}
			await batch.commit();
		}
		restoredCounts[name] = written;
	}
	return { restoredCounts };
}
