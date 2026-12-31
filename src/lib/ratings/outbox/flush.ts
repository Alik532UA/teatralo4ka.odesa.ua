import { retryBackoffMs } from './backoff.ts';
import { makeOutboxKey, type OutboxFieldKey, type OutboxRecord, type OutboxStore, type OutboxValue } from './idbStore.ts';
import type { Semester } from '../core/index.ts';

export const COMMIT_DELAY_MS = 1000;
export const MAX_WAIT_MS = 8000;
export const BLUR_DELAY_MS = 300;
export const MAX_BATCH_SIZE = 25;

export interface ApplyChangeResult {
	cellId: string;
	sem: Semester;
	field: string;
	status: 'ok' | 'stale' | 'forbidden' | 'invalid' | 'frozen';
	value?: unknown;
}

export interface OutboxSender {
	send(
		opId: string,
		changes: Array<{ cellId: string; sem: Semester; field: OutboxFieldKey; value: OutboxValue; t: number }>
	): Promise<ApplyChangeResult[]>;
}

export interface OutboxEngineOptions {
	store: OutboxStore;
	sender: OutboxSender;
	now?: () => number;
	newOpId?: () => string;
	jitterSeed?: () => number;
	commitDelayMs?: number;
	maxWaitMs?: number;
	onUpdate?: (records: OutboxRecord[]) => void;
	withLeaderLock?: <T>(fn: () => Promise<T>) => Promise<T | undefined>;
}

function defaultUuid(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}
	return `op-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

/**
 * Локально-перший двигун автозбереження (01 US-20…US-28, 05 §6).
 *
 * Гарантії:
 * - Коалесценція змін одного поля (лише останнє значення їде на сервер).
 * - Debounce `commitDelayMs` (1 с) + стеля очікування `maxWaitMs` (8 с).
 * - Відновлення `inflight → queued` зі збереженням `opId` для ідемпотентності.
 * - Жорстка ізоляція за `tid`: чужа черга ніколи не відправляється під іншим входом.
 */
export class OutboxEngine {
	private readonly store: OutboxStore;
	private readonly sender: OutboxSender;
	private readonly now: () => number;
	private readonly newOpId: () => string;
	private readonly jitterSeed?: () => number;
	private readonly commitDelayMs: number;
	private readonly maxWaitMs: number;
	private readonly onUpdate?: (records: OutboxRecord[]) => void;
	private readonly withLeaderLock?: <T>(fn: () => Promise<T>) => Promise<T | undefined>;

	private currentTid: string | null = null;
	private seq = 0;
	private timer: ReturnType<typeof setTimeout> | null = null;
	private flushing = false;

	constructor(opts: OutboxEngineOptions) {
		this.store = opts.store;
		this.sender = opts.sender;
		this.now = opts.now ?? (() => Date.now());
		this.newOpId = opts.newOpId ?? defaultUuid;
		this.jitterSeed = opts.jitterSeed;
		this.commitDelayMs = opts.commitDelayMs ?? COMMIT_DELAY_MS;
		this.maxWaitMs = opts.maxWaitMs ?? MAX_WAIT_MS;
		this.onUpdate = opts.onUpdate;
		this.withLeaderLock = opts.withLeaderLock;
	}

	async setActiveTeacher(tid: string | null): Promise<OutboxRecord[]> {
		this.clearTimer();
		this.currentTid = tid;
		if (!tid) {
			this.onUpdate?.([]);
			return [];
		}
		const records = await this.store.getByTid(tid);
		// Відновлення незавершених спроб після перезавантаження (05 §6 п.6).
		for (const r of records) {
			if (r.state === 'inflight') {
				r.state = 'queued';
				r.nextAt = this.now();
				await this.store.put(r);
			}
			if (r.seq > this.seq) this.seq = r.seq;
		}
		this.onUpdate?.(records);
		this.schedule(records);
		return records;
	}

	async enqueue(params: {
		tid: string;
		cellId: string;
		sem: Semester;
		field: OutboxFieldKey;
		value: OutboxValue;
		t: number;
	}): Promise<OutboxRecord> {
		const now = this.now();
		const key = makeOutboxKey(params.tid, params.cellId, params.sem, params.field);
		const prev = await this.store.get(key);
		this.seq += 1;
		const firstQueuedAt = prev && prev.state === 'queued' ? prev.firstQueuedAt : now;
		const maxDeadline = firstQueuedAt + this.maxWaitMs;
		const nextAt = Math.min(now + this.commitDelayMs, maxDeadline);
		const record: OutboxRecord = {
			key,
			tid: params.tid,
			cellId: params.cellId,
			sem: params.sem,
			field: params.field,
			value: params.value,
			t: params.t,
			seq: this.seq,
			firstQueuedAt,
			state: 'queued',
			tries: prev?.state === 'queued' ? prev.tries : 0,
			nextAt,
			opId: undefined,
			reason: undefined
		};
		await this.store.put(record);
		await this.emitAndSchedule();
		return record;
	}

	async shrinkDelayOnBlur(cellId: string, sem: Semester, field: OutboxFieldKey): Promise<void> {
		if (!this.currentTid) return;
		const key = makeOutboxKey(this.currentTid, cellId, sem, field);
		const rec = await this.store.get(key);
		if (!rec || rec.state !== 'queued') return;
		rec.nextAt = Math.min(rec.nextAt, this.now() + BLUR_DELAY_MS);
		await this.store.put(rec);
		await this.emitAndSchedule();
	}

	async retryRejected(key: string): Promise<void> {
		const rec = await this.store.get(key);
		if (!rec || rec.state !== 'rejected') return;
		rec.state = 'queued';
		rec.opId = undefined;
		rec.reason = undefined;
		rec.nextAt = this.now();
		rec.tries = 0;
		await this.store.put(rec);
		await this.emitAndSchedule();
	}

	async discardRecord(key: string): Promise<void> {
		await this.store.remove([key]);
		await this.emitAndSchedule();
	}

	async getForeignRecords(currentTid: string | null): Promise<OutboxRecord[]> {
		const all = await this.store.getAll();
		return all.filter((r) => r.tid !== currentTid);
	}

	async flushNow(forceAllDue = false): Promise<boolean> {
		if (!this.currentTid || this.flushing) return false;
		const run = async () => {
			if (!this.currentTid || this.flushing) return false;
			this.flushing = true;
			try {
				const tid = this.currentTid;
				const now = this.now();
				const all = await this.store.getByTid(tid);
				const due = all
					.filter((r) => r.state === 'queued' && (forceAllDue || r.nextAt <= now))
					.sort((a, b) => a.nextAt - b.nextAt)
					.slice(0, MAX_BATCH_SIZE);
				if (due.length === 0) return false;

				// Якщо всі записи вже мають один і той самий opId (після reload) — перевикористати його.
				const reuseOpId = due.every((r) => r.opId && r.opId === due[0].opId) ? due[0].opId : undefined;
				const opId = reuseOpId ?? this.newOpId();

				for (const r of due) {
					r.state = 'inflight';
					r.opId = opId;
					await this.store.put(r);
				}
				if (this.currentTid === tid) {
					this.onUpdate?.(await this.store.getByTid(tid));
				}

				try {
					const results = await this.sender.send(
						opId,
						due.map((r) => ({ cellId: r.cellId, sem: r.sem, field: r.field, value: r.value, t: r.t }))
					);
					const toRemove: string[] = [];
					for (const r of due) {
						// Перевірка: чи не з'явилася новіша зміна або чи не видалив користувач запис під час відправки.
						const latest = await this.store.get(r.key);
						if (!latest || latest.seq !== r.seq) continue;
						const outcome = results.find(
							(res) => res.cellId === r.cellId && res.sem === r.sem && res.field === r.field
						);
						if (!outcome || outcome.status === 'ok' || outcome.status === 'stale') {
							toRemove.push(r.key);
						} else {
							r.state = 'rejected';
							r.reason = outcome.status;
							await this.store.put(r);
						}
					}
					if (toRemove.length > 0) await this.store.remove(toRemove);
				} catch {
					const retryTime = this.now();
					for (const r of due) {
						const latest = await this.store.get(r.key);
						if (!latest || latest.seq !== r.seq) continue;
						const tries = r.tries + 1;
						r.state = 'queued';
						r.tries = tries;
						r.nextAt = retryTime + retryBackoffMs(tries, this.jitterSeed?.());
						await this.store.put(r);
					}
				}
				await this.emitAndSchedule();
				return true;
			} finally {
				this.flushing = false;
			}
		};

		if (this.withLeaderLock) {
			const res = await this.withLeaderLock(run);
			return Boolean(res);
		}
		return run();
	}

	dispose(): void {
		this.clearTimer();
	}

	private clearTimer(): void {
		if (this.timer !== null) {
			clearTimeout(this.timer);
			this.timer = null;
		}
	}

	private async emitAndSchedule(): Promise<void> {
		if (!this.currentTid) {
			this.onUpdate?.([]);
			return;
		}
		const records = await this.store.getByTid(this.currentTid);
		this.onUpdate?.(records);
		this.schedule(records);
	}

	private schedule(records: OutboxRecord[]): void {
		this.clearTimer();
		const queued = records.filter((r) => r.state === 'queued');
		if (queued.length === 0) return;
		const earliest = Math.min(...queued.map((r) => r.nextAt));
		const delay = Math.max(0, earliest - this.now());
		this.timer = setTimeout(() => {
			void this.flushNow();
		}, delay);
	}
}
