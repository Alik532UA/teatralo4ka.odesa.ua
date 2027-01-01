import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { logger } from 'firebase-functions';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { BACKUP_COLLECTIONS, type BackupPayload } from '../lib/backupRestore.ts';
import { REGION } from '../lib/env.ts';

// `teacherAuth` навмисно НЕ включається в JSON-бекап (хеші PIN ізольовано).
export async function buildBackupPayload(firestore: FirebaseFirestore.Firestore): Promise<{
	payload: BackupPayload;
	counts: Record<string, number>;
}> {
	const payload: BackupPayload = {};
	const counts: Record<string, number> = {};

	for (const name of BACKUP_COLLECTIONS) {
		const snap = await firestore.collection(name).get();
		payload[name] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
		counts[name] = snap.size;
	}
	return { payload, counts };
}

export async function runBackupSnapshot(kind: 'scheduled' | 'manual') {
	const firestore = getFirestore();
	const dateKey = new Date().toISOString().slice(0, 10);
	const { payload, counts } = await buildBackupPayload(firestore);

	const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true';
	const dedicatedBucket = process.env.RATINGS_BACKUP_BUCKET?.trim() || '';
	const retentionDaysRaw = Number(process.env.RATINGS_BACKUP_RETENTION_DAYS ?? 90);
	const retentionDays = Number.isInteger(retentionDaysRaw) && retentionDaysRaw > 0 ? retentionDaysRaw : 90;
	let path = `backups/${dateKey}/${kind}-${Date.now()}.json`;

	if (!isEmulator) {
		const bucket = dedicatedBucket ? getStorage().bucket(dedicatedBucket) : getStorage().bucket();
		const file = bucket.file(path);
		await file.save(JSON.stringify(payload), {
			contentType: 'application/json',
			metadata: {
				cacheControl: 'private, max-age=0',
				metadata: { retentionDays: String(retentionDays) }
			}
		});
		if (dedicatedBucket) {
			path = `gs://${dedicatedBucket}/${path}`;
		}
	} else {
		path = `emulator://${path}`;
	}

	await firestore.collection('backups').add({
		kind,
		path,
		counts,
		dedicatedBucket: Boolean(dedicatedBucket),
		retentionDays,
		at: Timestamp.now(),
		status: 'ok'
	});

	logger.info('backup snapshot completed', { kind, counts, dedicatedBucket: Boolean(dedicatedBucket), retentionDays });
	return { ok: true, path, counts, retentionDays, dedicatedBucket: Boolean(dedicatedBucket) };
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
