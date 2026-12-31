import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { logger } from 'firebase-functions';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { REGION } from '../lib/env.ts';

// `teacherAuth` навмисно НЕ включається в JSON-бекап (хеші PIN ізольовано).
const BACKUP_COLLECTIONS = [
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

export async function runBackupSnapshot(kind: 'scheduled' | 'manual') {
	const firestore = getFirestore();
	const dateKey = new Date().toISOString().slice(0, 10);
	const payload: Record<string, unknown[]> = {};
	const counts: Record<string, number> = {};

	for (const name of BACKUP_COLLECTIONS) {
		const snap = await firestore.collection(name).get();
		payload[name] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
		counts[name] = snap.size;
	}

	const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true';
	let path = `backups/${dateKey}/${kind}-${Date.now()}.json`;

	if (!isEmulator) {
		const bucket = getStorage().bucket();
		const file = bucket.file(path);
		await file.save(JSON.stringify(payload), { contentType: 'application/json' });
	} else {
		path = `emulator://${path}`;
	}

	await firestore.collection('backups').add({
		kind,
		path,
		counts,
		at: Timestamp.now(),
		status: 'ok'
	});

	logger.info('backup snapshot completed', { kind, counts });
	return { ok: true, path, counts };
}

export const scheduledBackup = onSchedule(
	{
		region: REGION,
		schedule: '30 3 * * *',
		timeZone: 'Europe/Kyiv',
		maxInstances: 1
	},
	async () => {
		await runBackupSnapshot('scheduled');
	}
);
