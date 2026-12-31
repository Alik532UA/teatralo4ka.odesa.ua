import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatCountdown, loginDelaySec, retryBackoffMs } from './backoff.ts';
import { COMMIT_DELAY_MS, MAX_BATCH_SIZE, MAX_WAIT_MS, OutboxEngine, type OutboxSender } from './flush.ts';
import { openIdbOutboxStore, type OutboxRecord } from './idbStore.ts';
import { fieldFromPercent } from '../core/index.ts';

describe('outbox backoff helpers', () => {
	it('computes exponential retry delays with ±20% jitter capped at 60s', () => {
		expect(retryBackoffMs(1, 0.5)).toBe(2000);
		expect(retryBackoffMs(2, 0.5)).toBe(4000);
		expect(retryBackoffMs(3, 0.5)).toBe(8000);
		expect(retryBackoffMs(6, 0.5)).toBe(60000);
		expect(retryBackoffMs(20, 0.5)).toBe(60000);
		expect(retryBackoffMs(1, 0)).toBe(1600);
		expect(retryBackoffMs(1, 1)).toBe(2400);
	});

	it('computes login delay sequence and countdown labels', () => {
		expect([1, 2, 3, 4, 11].map(loginDelaySec)).toEqual([1, 2, 4, 8, 900]);
		expect(formatCountdown(5100)).toBe('6 с');
		expect(formatCountdown(72000)).toBe('1 хв 12 с');
	});
});

describe('OutboxEngine with IndexedDB and fake timers (05 §6)', () => {
	let dbSeq = 0;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
		vi.setSystemTime(new Date('2026-12-31T10:00:00Z'));
		dbSeq += 1;
	});

	const drain = async () => {
		for (let i = 0; i < 200; i += 1) {
			await new Promise<void>((resolve) => setImmediate(resolve));
		}
	};

	afterEach(() => {
		vi.useRealTimers();
	});

	it('coalesces rapid edits of the same field into a single request (US-21, US-22)', async () => {
		const store = await openIdbOutboxStore(`test-outbox-${dbSeq}`);
		const send = vi.fn<OutboxSender['send']>(async (_opId, changes) =>
			changes.map((c) => ({ cellId: c.cellId, sem: c.sem, field: c.field, status: 'ok' as const }))
		);
		const engine = new OutboxEngine({ store, sender: { send } });
		await engine.setActiveTeacher('t1');

		await engine.enqueue({ tid: 't1', cellId: 'c1', sem: 1, field: 'work', value: fieldFromPercent(70), t: 100 });
		await vi.advanceTimersByTimeAsync(500);
		await engine.enqueue({ tid: 't1', cellId: 'c1', sem: 1, field: 'work', value: fieldFromPercent(85), t: 600 });
		await vi.advanceTimersByTimeAsync(COMMIT_DELAY_MS - 10);
		expect(send).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(20);
		await drain();
		expect(send).toHaveBeenCalledTimes(1);
		expect(send.mock.calls[0][1]).toHaveLength(1);
		expect(send.mock.calls[0][1][0].value).toEqual(fieldFromPercent(85));
		expect(await store.getByTid('t1')).toHaveLength(0);
		store.close?.();
	});

	it('flushes at maxWait (8s) even when user keeps editing', async () => {
		const store = await openIdbOutboxStore(`test-outbox-${dbSeq}`);
		const send = vi.fn<OutboxSender['send']>(async (_opId, changes) =>
			changes.map((c) => ({ cellId: c.cellId, sem: c.sem, field: c.field, status: 'ok' as const }))
		);
		const engine = new OutboxEngine({ store, sender: { send } });
		await engine.setActiveTeacher('t1');

		for (let i = 0; i <= 10; i += 1) {
			await engine.enqueue({ tid: 't1', cellId: 'c1', sem: 1, field: 'att', value: fieldFromPercent(80 + i), t: Date.now() });
			await vi.advanceTimersByTimeAsync(850);
		}
		expect(send).toHaveBeenCalled();
		expect(MAX_WAIT_MS).toBe(8000);
		store.close?.();
	});

	it('retries on network error with backoff and preserves records across reload', async () => {
		const dbName = `test-outbox-${dbSeq}`;
		const store1 = await openIdbOutboxStore(dbName);
		const send1 = vi.fn<OutboxSender['send']>(async () => {
			throw new Error('offline');
		});
		const engine1 = new OutboxEngine({ store: store1, sender: { send: send1 }, jitterSeed: () => 0.5 });
		await engine1.setActiveTeacher('t1');
		await engine1.enqueue({ tid: 't1', cellId: 'c1', sem: 1, field: 'work', value: fieldFromPercent(90), t: 100 });
		await vi.advanceTimersByTimeAsync(COMMIT_DELAY_MS + 10);
		await drain();
		expect(send1).toHaveBeenCalledTimes(1);
		const afterFail = await store1.getByTid('t1');
		expect(afterFail).toHaveLength(1);
		expect(afterFail[0].tries).toBe(1);
		engine1.dispose();
		store1.close?.();

		// Симуляція перезавантаження вкладки
		const store2 = await openIdbOutboxStore(dbName);
		const send2 = vi.fn<OutboxSender['send']>(async (_opId, changes) =>
			changes.map((c) => ({ cellId: c.cellId, sem: c.sem, field: c.field, status: 'ok' as const }))
		);
		const engine2 = new OutboxEngine({ store: store2, sender: { send: send2 }, jitterSeed: () => 0.5 });
		await engine2.setActiveTeacher('t1');
		await vi.advanceTimersByTimeAsync(2100);
		await drain();
		expect(send2).toHaveBeenCalledTimes(1);
		expect(await store2.getByTid('t1')).toHaveLength(0);
		store2.close?.();
	});

	it('recovers inflight records with the SAME opId for idempotency', async () => {
		const dbName = `test-outbox-${dbSeq}`;
		const store = await openIdbOutboxStore(dbName);
		await store.put({
			key: 't1|c1|1|work',
			tid: 't1',
			cellId: 'c1',
			sem: 1,
			field: 'work',
			value: fieldFromPercent(88),
			t: 100,
			seq: 1,
			firstQueuedAt: 100,
			state: 'inflight',
			opId: 'fixed-op-id-1234',
			tries: 0,
			nextAt: 0
		});
		const send = vi.fn<OutboxSender['send']>(async (_opId, changes) =>
			changes.map((c) => ({ cellId: c.cellId, sem: c.sem, field: c.field, status: 'ok' as const }))
		);
		const engine = new OutboxEngine({ store, sender: { send } });
		await engine.setActiveTeacher('t1');
		await vi.advanceTimersByTimeAsync(10);
		await drain();
		expect(send).toHaveBeenCalledTimes(1);
		expect(send.mock.calls[0][0]).toBe('fixed-op-id-1234');
		store.close?.();
	});

	it('never sends another teacher records (logout guard / tid isolation)', async () => {
		const store = await openIdbOutboxStore(`test-outbox-${dbSeq}`);
		const send = vi.fn<OutboxSender['send']>(async (_opId, changes) =>
			changes.map((c) => ({ cellId: c.cellId, sem: c.sem, field: c.field, status: 'ok' as const }))
		);
		const engine = new OutboxEngine({ store, sender: { send } });
		await engine.setActiveTeacher('t1');
		await engine.enqueue({ tid: 't1', cellId: 'c1', sem: 1, field: 'work', value: fieldFromPercent(75), t: 100 });

		// Вхід іншого викладача
		await engine.setActiveTeacher('t2');
		await vi.advanceTimersByTimeAsync(COMMIT_DELAY_MS + 5000);
		expect(send).not.toHaveBeenCalled();
		const foreign = await engine.getForeignRecords('t2');
		expect(foreign).toHaveLength(1);
		expect(foreign[0].tid).toBe('t1');
		store.close?.();
	});

	it('marks rejected changes visibly and respects batch cap of 25', async () => {
		const store = await openIdbOutboxStore(`test-outbox-${dbSeq}`);
		let updates: OutboxRecord[] = [];
		const send = vi.fn<OutboxSender['send']>(async (_opId, changes) =>
			changes.map((c) => ({ cellId: c.cellId, sem: c.sem, field: c.field, status: 'frozen' as const }))
		);
		const engine = new OutboxEngine({ store, sender: { send }, onUpdate: (r) => (updates = r) });
		await engine.setActiveTeacher('t1');
		for (let i = 0; i < 30; i += 1) {
			await engine.enqueue({ tid: 't1', cellId: `c${i}`, sem: 1, field: 'work', value: fieldFromPercent(80), t: 100 });
		}
		await vi.advanceTimersByTimeAsync(COMMIT_DELAY_MS + 10);
		await drain();
		expect(send).toHaveBeenCalledTimes(1);
		expect(send.mock.calls[0][1]).toHaveLength(MAX_BATCH_SIZE);
		expect(updates.filter((u) => u.state === 'rejected')).toHaveLength(MAX_BATCH_SIZE);
		store.close?.();
	});

	it('retryRejected clears opId so server does not replay a cached rejection', async () => {
		const store = await openIdbOutboxStore(`test-outbox-${dbSeq}`);
		let attempt = 0;
		const seenOpIds: string[] = [];
		const send = vi.fn<OutboxSender['send']>(async (opId, changes) => {
			seenOpIds.push(opId);
			attempt += 1;
			return changes.map((c) => ({
				cellId: c.cellId,
				sem: c.sem,
				field: c.field,
				status: attempt === 1 ? ('frozen' as const) : ('ok' as const)
			}));
		});
		const engine = new OutboxEngine({ store, sender: { send } });
		await engine.setActiveTeacher('t1');
		await engine.enqueue({ tid: 't1', cellId: 'c1', sem: 1, field: 'work', value: fieldFromPercent(80), t: 100 });
		await vi.advanceTimersByTimeAsync(COMMIT_DELAY_MS + 10);
		await drain();
		expect(seenOpIds).toHaveLength(1);
		await engine.retryRejected('t1|c1|1|work');
		await vi.advanceTimersByTimeAsync(10);
		await drain();
		expect(seenOpIds).toHaveLength(2);
		expect(seenOpIds[1]).not.toBe(seenOpIds[0]);
		expect(await store.getByTid('t1')).toHaveLength(0);
		store.close?.();
	});

	it('does not resurrect a record discarded while inflight', async () => {
		const store = await openIdbOutboxStore(`test-outbox-${dbSeq}`);
		let rejectReq!: (err: Error) => void;
		const send = vi.fn<OutboxSender['send']>(
			() =>
				new Promise((_, rej) => {
					rejectReq = rej;
				})
		);
		const engine = new OutboxEngine({ store, sender: { send } });
		await engine.setActiveTeacher('t1');
		await engine.enqueue({ tid: 't1', cellId: 'c1', sem: 1, field: 'work', value: fieldFromPercent(80), t: 100 });
		await vi.advanceTimersByTimeAsync(COMMIT_DELAY_MS + 10);
		await drain();
		expect(send).toHaveBeenCalledTimes(1);
		await engine.discardRecord('t1|c1|1|work');
		rejectReq(new Error('network error'));
		await drain();
		expect(await store.getByTid('t1')).toHaveLength(0);
		store.close?.();
	});

	it('does not emit previous teacher records when flushed after switching teachers', async () => {
		const store = await openIdbOutboxStore(`test-outbox-${dbSeq}`);
		let resolveReq!: (res: Awaited<ReturnType<OutboxSender['send']>>) => void;
		const send = vi.fn<OutboxSender['send']>(
			() =>
				new Promise((res) => {
					resolveReq = res;
				})
		);
		const emissions: OutboxRecord[][] = [];
		const engine = new OutboxEngine({ store, sender: { send }, onUpdate: (r) => emissions.push(r) });
		await engine.setActiveTeacher('t1');
		await engine.enqueue({ tid: 't1', cellId: 'c1', sem: 1, field: 'work', value: fieldFromPercent(80), t: 100 });
		await vi.advanceTimersByTimeAsync(COMMIT_DELAY_MS + 10);
		await drain();
		await engine.setActiveTeacher('t2');
		const beforeResolve = emissions.length;
		resolveReq([{ cellId: 'c1', sem: 1, field: 'work', status: 'ok' }]);
		await drain();
		for (const recs of emissions.slice(beforeResolve)) {
			expect(recs.every((r) => r.tid === 't2')).toBe(true);
		}
		store.close?.();
	});
});
