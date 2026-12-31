import { onAuthStateChanged, signInWithCustomToken, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { storage } from '#lib/services/storage';
import { ratingsApi } from '../firebase/api.ts';
import { applySessionPersistence, getRatingsFirebase, wipeRatingsLocalCache } from '../firebase/client.ts';
import { formatCountdown } from '../outbox/backoff.ts';

const KEY_OFFSET = 'ratings_clock_offset';
const KEY_DEVICE = 'ratings_device_id';
const KEY_SHARED = 'ratings_shared_device';
const KEY_LOCKOUT_PREFIX = 'ratings_lockout_';

export interface TeacherProfile {
	id: string;
	displayName: string;
	shortName: string;
	subjects: string[];
	profileConfirmedAt: unknown | null;
}

export class RatingsSession {
	ready = $state(false);
	tid = $state<string | null>(null);
	profile = $state<TeacherProfile | null>(null);
	isAdmin = $state(false);
	offlineSupported = $state(true);
	clockOffsetMs = $state(0);
	loginError = $state<string | null>(null);
	lockoutUntilMs = $state(0);
	lockoutRemainingMs = $state(0);
	sharedDevice = $state(false);
	busy = $state(false);

	private unsubAuth: (() => void) | null = null;
	private countdownTimer: ReturnType<typeof setInterval> | null = null;
	private authSeq = 0;
	private teacherChangeCb: ((tid: string | null) => void) | undefined = undefined;

	get deviceId(): string {
		let id = storage.get(KEY_DEVICE);
		if (!id) {
			id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
				? crypto.randomUUID()
				: `dev-${Date.now()}`;
			storage.set(KEY_DEVICE, id);
		}
		return id;
	}

	get lockoutText(): string {
		return formatCountdown(this.lockoutRemainingMs);
	}

	adjustedNow(): number {
		return Date.now() + this.clockOffsetMs;
	}

	start(onTeacherChange?: (tid: string | null) => void): () => void {
		const storedOffset = Number(storage.get(KEY_OFFSET) ?? '0');
		if (Number.isFinite(storedOffset)) this.clockOffsetMs = storedOffset;
		this.sharedDevice = storage.get(KEY_SHARED) === '1';
		this.teacherChangeCb = onTeacherChange;

		this.attachAuthListener();

		return () => {
			this.authSeq += 1;
			this.unsubAuth?.();
			this.unsubAuth = null;
			this.teacherChangeCb = undefined;
			this.clearCountdown();
		};
	}

	private attachAuthListener(): void {
		this.unsubAuth?.();
		const { auth, db, offlineSupported } = getRatingsFirebase();
		this.offlineSupported = offlineSupported;

		this.unsubAuth = onAuthStateChanged(auth, async (user) => {
			const seq = ++this.authSeq;
			if (!user) {
				this.tid = null;
				this.profile = null;
				this.isAdmin = false;
				this.ready = true;
				this.teacherChangeCb?.(null);
				return;
			}
			try {
				const tokenRes = await user.getIdTokenResult();
				if (seq !== this.authSeq) return;
				if (tokenRes.claims.role === 'admin') {
					this.isAdmin = true;
					this.tid = null;
					this.profile = null;
					this.ready = true;
					this.teacherChangeCb?.(null);
					return;
				}
				const tid = typeof tokenRes.claims.tid === 'string' ? tokenRes.claims.tid : null;
				this.tid = tid;
				this.isAdmin = false;
				if (tid) {
					try {
						const snap = await getDoc(doc(db, 'teachers', tid));
						if (seq !== this.authSeq) return;
						if (snap.exists()) {
							const d = snap.data();
							this.profile = {
								id: tid,
								displayName: String(d.displayName ?? tid),
								shortName: String(d.shortName ?? tid),
								subjects: Array.isArray(d.subjects) ? d.subjects.map(String) : [],
								profileConfirmedAt: d.profileConfirmedAt ?? null
							};
						}
					} catch {
						// Офлайн або відкликаний токен — лишаємо попередній стан
					}
				}
				if (seq !== this.authSeq) return;
				this.ready = true;
				this.teacherChangeCb?.(tid);
			} catch {
				// Тимчасова помилка мережі/токена не повинна залишати нескінченний спінер.
				if (seq === this.authSeq) this.ready = true;
			}
		});
	}

	restoreLockout(teacherId: string): void {
		const raw = Number(storage.get(`${KEY_LOCKOUT_PREFIX}${teacherId}`) ?? '0');
		if (raw > Date.now()) {
			this.startCountdown(teacherId, raw - Date.now());
		} else {
			this.clearCountdown();
			this.lockoutUntilMs = 0;
			this.lockoutRemainingMs = 0;
		}
	}

	async login(teacherId: string, pin: string, shared: boolean): Promise<boolean> {
		this.busy = true;
		this.loginError = null;
		this.sharedDevice = shared;
		storage.set(KEY_SHARED, shared ? '1' : '0');
		try {
			await applySessionPersistence(shared);
			const res = await ratingsApi.loginWithPin({
				teacherId,
				pin,
				deviceId: this.deviceId
			});
			this.clockOffsetMs = res.serverTime - Date.now();
			storage.set(KEY_OFFSET, String(this.clockOffsetMs));
			storage.remove(`${KEY_LOCKOUT_PREFIX}${teacherId}`);
			this.clearCountdown();
			const { auth } = getRatingsFirebase();
			await signInWithCustomToken(auth, res.token);
			this.profile = res.profile;
			this.tid = teacherId;
			return true;
		} catch (err: unknown) {
			const e = err as { code?: string; message?: string; details?: { retryAfterMs?: number } };
			const retryMs = Number(e?.details?.retryAfterMs ?? 0);
			if (retryMs > 0) {
				this.startCountdown(teacherId, retryMs);
			}
			const code = e?.code ?? '';
			if (code.includes('resource-exhausted')) {
				this.loginError = 'Забагато спроб. Зачекайте завершення відліку.';
			} else if (code.includes('unavailable') || code.includes('deadline-exceeded') || code.includes('network')) {
				this.loginError = 'Немає звʼязку з сервером. Спробуйте ще раз.';
			} else {
				this.loginError = 'Невірний PIN';
			}
			return false;
		} finally {
			this.busy = false;
		}
	}

	async confirmProfile(ok: boolean): Promise<void> {
		await ratingsApi.confirmProfile({ ok });
		if (ok && this.profile) {
			this.profile = { ...this.profile, profileConfirmedAt: Date.now() };
		}
	}

	async logout(): Promise<void> {
		this.authSeq += 1;
		const { auth } = getRatingsFirebase();
		await signOut(auth);
		if (this.sharedDevice) {
			await wipeRatingsLocalCache();
			// Повторно прив'язуємо слухач Auth до нового екземпляра Firebase після deleteApp().
			this.attachAuthListener();
		}
		this.tid = null;
		this.profile = null;
		this.isAdmin = false;
	}

	private startCountdown(teacherId: string, ms: number): void {
		this.clearCountdown();
		this.lockoutUntilMs = Date.now() + ms;
		this.lockoutRemainingMs = ms;
		storage.set(`${KEY_LOCKOUT_PREFIX}${teacherId}`, String(this.lockoutUntilMs));
		this.countdownTimer = setInterval(() => {
			const rem = Math.max(0, this.lockoutUntilMs - Date.now());
			this.lockoutRemainingMs = rem;
			if (rem <= 0) {
				this.clearCountdown();
				storage.remove(`${KEY_LOCKOUT_PREFIX}${teacherId}`);
			}
		}, 250);
	}

	private clearCountdown(): void {
		if (this.countdownTimer !== null) {
			clearInterval(this.countdownTimer);
			this.countdownTimer = null;
		}
	}
}
