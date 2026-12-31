import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { FieldValue, Semester } from '../core/index.ts';

export type OutboxFieldKey = 'att' | 'beh' | 'ctl' | 'work' | 'na';
export type OutboxValue = FieldValue | { na: boolean } | { clear: true };
export type OutboxState = 'queued' | 'inflight' | 'rejected';

export interface OutboxRecord {
	key: string;
	tid: string;
	cellId: string;
	sem: Semester;
	field: OutboxFieldKey;
	value: OutboxValue;
	t: number;
	seq: number;
	firstQueuedAt: number;
	state: OutboxState;
	opId?: string;
	tries: number;
	nextAt: number;
	reason?: string;
}

interface OutboxSchema extends DBSchema {
	changes: {
		key: string;
		value: OutboxRecord;
		indexes: { 'by-tid': string; 'by-state': OutboxState };
	};
}

export const OUTBOX_DB_NAME = 'ratings-outbox';
export const OUTBOX_DB_VERSION = 1;

export function makeOutboxKey(tid: string, cellId: string, sem: Semester, field: OutboxFieldKey): string {
	return `${tid}|${cellId}|${sem}|${field}`;
}

export interface OutboxStore {
	getAll(): Promise<OutboxRecord[]>;
	getByTid(tid: string): Promise<OutboxRecord[]>;
	get(key: string): Promise<OutboxRecord | undefined>;
	put(record: OutboxRecord): Promise<void>;
	remove(keys: readonly string[]): Promise<void>;
	clearByTid(tid: string): Promise<void>;
	close?(): void;
}

export async function openIdbOutboxStore(dbName: string = OUTBOX_DB_NAME): Promise<OutboxStore> {
	const db: IDBPDatabase<OutboxSchema> = await openDB<OutboxSchema>(dbName, OUTBOX_DB_VERSION, {
		upgrade(database) {
			if (!database.objectStoreNames.contains('changes')) {
				const store = database.createObjectStore('changes', { keyPath: 'key' });
				store.createIndex('by-tid', 'tid');
				store.createIndex('by-state', 'state');
			}
		}
	});
	return {
		getAll: () => db.getAll('changes'),
		getByTid: (tid) => db.getAllFromIndex('changes', 'by-tid', tid),
		get: (key) => db.get('changes', key),
		put: async (record) => {
			await db.put('changes', record);
		},
		remove: async (keys) => {
			const tx = db.transaction('changes', 'readwrite');
			for (const k of keys) await tx.store.delete(k);
			await tx.done;
		},
		clearByTid: async (tid) => {
			const tx = db.transaction('changes', 'readwrite');
			const idx = tx.store.index('by-tid');
			let cursor = await idx.openCursor(tid);
			while (cursor) {
				await cursor.delete();
				cursor = await cursor.continue();
			}
			await tx.done;
		},
		close: () => db.close()
	};
}

/** Спрощене сховище у пам'яті (запасний варіант без IndexedDB). */
export function createMemoryOutboxStore(): OutboxStore {
	const map = new Map<string, OutboxRecord>();
	return {
		getAll: async () => [...map.values()].map((r) => ({ ...r })),
		getByTid: async (tid) => [...map.values()].filter((r) => r.tid === tid).map((r) => ({ ...r })),
		get: async (key) => {
			const v = map.get(key);
			return v ? { ...v } : undefined;
		},
		put: async (record) => {
			map.set(record.key, { ...record });
		},
		remove: async (keys) => {
			for (const k of keys) map.delete(k);
		},
		clearByTid: async (tid) => {
			for (const [k, v] of map.entries()) {
				if (v.tid === tid) map.delete(k);
			}
		}
	};
}
