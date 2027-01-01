import { ratingsOutboxName } from '../firebase/ratingsConfig.ts';
import { SvelteMap } from 'svelte/reactivity';
import { ratingsApi } from '../firebase/api.ts';
import { OutboxEngine } from '../outbox/flush.ts';
import {
	createMemoryOutboxStore,
	makeOutboxKey,
	openIdbOutboxStore,
	type OutboxFieldKey,
	type OutboxRecord,
	type OutboxStore,
	type OutboxValue
} from '../outbox/idbStore.ts';
import type { Semester } from '../core/index.ts';

/**
 * Реактивна обгортка над OutboxEngine (01 US-20…US-28, 05 §6).
 *
 * Відповідає за:
 * - статус у шапці («Усе збережено», «Зберігається… (N)», «Немає зв'язку»);
 * - локальний оверлей полів для миттєвого оптимістичного відображення;
 * - Web Locks (один лідер між вкладками) + BroadcastChannel;
 * - блокування виходу при незбережених змінах (US-26);
 * - відокремлення чужих незбережених записів.
 */
export class SyncController {
	online = $state(true);
	records = $state<OutboxRecord[]>([]);
	foreignRecords = $state<OutboxRecord[]>([]);
	overlay = new SvelteMap<string, OutboxValue>();
	private engine: OutboxEngine | null = null;
	private store: OutboxStore | null = null;
	private channel: BroadcastChannel | null = null;
	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private activeTid: string | null = null;

	get pendingCount(): number {
		return this.records.filter((r) => r.state === 'queued' || r.state === 'inflight').length;
	}

	get rejectedRecords(): OutboxRecord[] {
		return this.records.filter((r) => r.state === 'rejected');
	}

	get statusKind(): 'saved' | 'saving' | 'offline' | 'error' {
		if (this.rejectedRecords.length > 0) return 'error';
		if (!this.online && this.pendingCount > 0) return 'offline';
		if (this.pendingCount > 0) return 'saving';
		return 'saved';
	}

	get statusLabel(): string {
		if (this.rejectedRecords.length > 0) {
			return `${this.rejectedRecords.length} змін не збережено`;
		}
		if (!this.online && this.pendingCount > 0) {
			return `Немає зв'язку — збережено на пристрої (${this.pendingCount})`;
		}
		if (this.pendingCount > 0) {
			return `Зберігається… (${this.pendingCount})`;
		}
		return 'Усе збережено';
	}

	fieldState(cellId: string, sem: Semester, field: OutboxFieldKey): 'saved' | 'pending' | 'rejected' {
		if (!this.activeTid) return 'saved';
		const key = makeOutboxKey(this.activeTid, cellId, sem, field);
		const rec = this.records.find((r) => r.key === key);
		if (!rec) return 'saved';
		return rec.state === 'rejected' ? 'rejected' : 'pending';
	}

	getOverlayValue(cellId: string, sem: Semester, field: OutboxFieldKey): OutboxValue | undefined {
		if (!this.activeTid) return undefined;
		return this.overlay.get(makeOutboxKey(this.activeTid, cellId, sem, field));
	}

	private applyRecords(recs: OutboxRecord[]): void {
		this.records = recs;
		this.overlay.clear();
		for (const r of recs) {
			this.overlay.set(r.key, r.value);
		}
	}

	async init(): Promise<() => void> {
		this.online = typeof navigator !== 'undefined' ? navigator.onLine : true;
		try {
			this.store = await openIdbOutboxStore(ratingsOutboxName());
		} catch {
			this.store = createMemoryOutboxStore();
		}

		const withLeaderLock = async <T>(fn: () => Promise<T>): Promise<T | undefined> => {
			if (typeof navigator !== 'undefined' && 'locks' in navigator && navigator.locks) {
				return navigator.locks.request('ratings-outbox-flush', { ifAvailable: true }, async (lock) => {
					if (!lock) return undefined;
					return fn();
				});
			}
			return fn();
		};

		this.engine = new OutboxEngine({
			store: this.store,
			sender: {
				send: async (opId, changes) => {
					const res = await ratingsApi.applyChanges({ opId, changes });
					return res.results;
				}
			},
			withLeaderLock,
			onUpdate: (recs) => {
				this.applyRecords(recs);
				this.channel?.postMessage({ type: 'updated' });
			}
		});

		if (typeof BroadcastChannel !== 'undefined') {
			this.channel = new BroadcastChannel('ratings-outbox');
			this.channel.onmessage = () => {
				const tid = this.activeTid;
				if (tid && this.store) {
					void this.store.getByTid(tid).then((recs) => {
						if (this.activeTid === tid) this.applyRecords(recs);
					});
				}
			};
		}

		// Закриваємо гонку: якщо session.start() встановив activeTid до завершення openIdbOutboxStore(),
		// синхронізуємо рушій одразу після ініціалізації.
		if (this.activeTid !== null) {
			const tid = this.activeTid;
			await this.engine.setActiveTeacher(tid);
			const foreign = await this.engine.getForeignRecords(tid);
			if (this.activeTid === tid) this.foreignRecords = foreign;
		}

		const onOnline = () => {
			this.online = true;
			void this.engine?.flushNow(true);
		};
		const onOffline = () => {
			this.online = false;
		};
		const onVisibility = () => {
			if (document.visibilityState === 'visible') {
				void this.engine?.flushNow(true);
			}
		};
		const onPageHide = () => {
			void this.engine?.flushNow(true);
		};

		window.addEventListener('online', onOnline);
		window.addEventListener('offline', onOffline);
		document.addEventListener('visibilitychange', onVisibility);
		window.addEventListener('pagehide', onPageHide);

		this.pollTimer = setInterval(() => {
			if (this.online && this.pendingCount > 0) {
				void this.engine?.flushNow();
			}
		}, 15000);

		return () => {
			window.removeEventListener('online', onOnline);
			window.removeEventListener('offline', onOffline);
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('pagehide', onPageHide);
			if (this.pollTimer !== null) clearInterval(this.pollTimer);
			this.channel?.close();
			this.engine?.dispose();
			this.channel = null;
			this.engine = null;
			this.store = null;
		};
	}

	async setActiveTeacher(tid: string | null): Promise<void> {
		this.activeTid = tid;
		if (!this.engine) {
			this.applyRecords([]);
			return;
		}
		await this.engine.setActiveTeacher(tid);
		const foreign = await this.engine.getForeignRecords(tid);
		if (this.activeTid === tid) this.foreignRecords = foreign;
	}

	async enqueue(params: { cellId: string; sem: Semester; field: OutboxFieldKey; value: OutboxValue; t: number }): Promise<void> {
		if (!this.activeTid || !this.engine) return;
		await this.engine.enqueue({ tid: this.activeTid, ...params });
	}

	async onBlur(cellId: string, sem: Semester, field: OutboxFieldKey): Promise<void> {
		await this.engine?.shrinkDelayOnBlur(cellId, sem, field);
	}

	async retry(key: string): Promise<void> {
		await this.engine?.retryRejected(key);
	}

	async discard(key: string): Promise<void> {
		await this.engine?.discardRecord(key);
		if (this.engine) this.foreignRecords = await this.engine.getForeignRecords(this.activeTid);
	}

	async flushNow(): Promise<void> {
		await this.engine?.flushNow(true);
	}
}
