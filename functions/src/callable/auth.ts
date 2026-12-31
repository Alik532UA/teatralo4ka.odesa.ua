import { getAuth } from 'firebase-admin/auth';
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, requireTeacher, writeAudit, writeSecurityEvent } from '../lib/auth.ts';
import { getPinPepper, PIN_PEPPER, TEACHER_CALLABLE_OPTS } from '../lib/env.ts';
import { dummyPinCheck, hashIp, isValidPinFormat, normalizePin, verifyPin } from '../lib/pin.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LOCK_SEC = 900; // 15 хвилин (04 §3.1)
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_FAILS = 30;
const IP_LOCK_MS = 60 * 1000;

export const loginWithPin = onCall(
	{
		...TEACHER_CALLABLE_OPTS,
		secrets: process.env.FUNCTIONS_EMULATOR === 'true' ? [] : [PIN_PEPPER]
	},
	async (request) => {
		const raw = (request.data ?? {}) as { teacherId?: unknown; pin?: unknown; deviceId?: unknown };
		const teacherId = typeof raw.teacherId === 'string' ? raw.teacherId.trim() : '';
		const pinRaw = typeof raw.pin === 'string' ? raw.pin : '';
		const deviceId = typeof raw.deviceId === 'string' ? raw.deviceId.slice(0, 64) : 'unknown';

		if (!teacherId || teacherId.length > 80 || !isValidPinFormat(pinRaw)) {
			throw new HttpsError('permission-denied', 'Невірний PIN');
		}

		const pin = normalizePin(pinRaw);
		const pepper = getPinPepper();
		const ipHeader = String(request.rawRequest?.ip ?? request.rawRequest?.headers?.['x-forwarded-for'] ?? '');
		const ipHash = hashIp(ipHeader, pepper);
		const firestore = db();

		const authRef = firestore.collection('teacherAuth').doc(teacherId);
		const attemptsRef = firestore.collection('loginAttempts').doc(teacherId);
		const ipLimitRef = firestore.collection('loginAttempts').doc(`_ip_${ipHash}`);

		const outcome = await firestore.runTransaction(async (tx) => {
			const nowMs = Date.now();
			const [authSnap, attemptsSnap, ipSnap] = await Promise.all([
				tx.get(authRef),
				tx.get(attemptsRef),
				tx.get(ipLimitRef)
			]);

			const attempts = attemptsSnap.data() ?? {};
			const lockedUntilMs = attempts.lockedUntil instanceof Timestamp ? attempts.lockedUntil.toMillis() : 0;
			if (nowMs < lockedUntilMs) {
				return { kind: 'locked' as const, retryAfterMs: lockedUntilMs - nowMs, serverTime: nowMs };
			}

			// М'який ліміт по IP
			const ipData = ipSnap.data() ?? {};
			const ipWindowStart = ipData.windowStart instanceof Timestamp ? ipData.windowStart.toMillis() : 0;
			const ipFails = nowMs - ipWindowStart < IP_WINDOW_MS ? Number(ipData.fails ?? 0) : 0;
			if (ipFails >= IP_MAX_FAILS) {
				return { kind: 'ip-limited' as const, retryAfterMs: IP_LOCK_MS, serverTime: nowMs };
			}

			const authData = authSnap.data();
			if (!authSnap.exists || !authData?.pinHash || !authData?.pinSalt) {
				dummyPinCheck(pin, pepper);
				const prevLastFail = attempts.lastFailAt instanceof Timestamp ? attempts.lastFailAt.toMillis() : 0;
				const prevFails = nowMs - prevLastFail > DAY_MS ? 0 : Number(attempts.fails ?? 0);
				const fails = prevFails + 1;
				const delaySec = Math.min(2 ** (fails - 1), MAX_LOCK_SEC);
				tx.set(attemptsRef, {
					fails,
					lastFailAt: Timestamp.fromMillis(nowMs),
					lockedUntil: Timestamp.fromMillis(nowMs + delaySec * 1000)
				});
				tx.set(ipLimitRef, {
					fails: ipFails + 1,
					windowStart: Timestamp.fromMillis(nowMs - ipWindowStart < IP_WINDOW_MS ? ipWindowStart : nowMs)
				});
				return { kind: 'fail' as const, retryAfterMs: delaySec * 1000, fails, serverTime: nowMs, missing: true };
			}

			const valid = verifyPin(pin, String(authData.pinSalt), String(authData.pinHash), pepper);
			const active = authData.active === true;

			if (!valid || !active) {
				const prevLastFail = attempts.lastFailAt instanceof Timestamp ? attempts.lastFailAt.toMillis() : 0;
				const prevFails = nowMs - prevLastFail > DAY_MS ? 0 : Number(attempts.fails ?? 0);
				const fails = prevFails + 1;
				const delaySec = Math.min(2 ** (fails - 1), MAX_LOCK_SEC);
				tx.set(attemptsRef, {
					fails,
					lastFailAt: Timestamp.fromMillis(nowMs),
					lockedUntil: Timestamp.fromMillis(nowMs + delaySec * 1000)
				});
				tx.set(ipLimitRef, {
					fails: ipFails + 1,
					windowStart: Timestamp.fromMillis(nowMs - ipWindowStart < IP_WINDOW_MS ? ipWindowStart : nowMs)
				});
				return {
					kind: 'fail' as const,
					retryAfterMs: delaySec * 1000,
					fails,
					serverTime: nowMs,
					revoked: valid && !active
				};
			}

			tx.set(attemptsRef, { fails: 0, lastFailAt: null, lockedUntil: null });
			return { kind: 'ok' as const, sv: Number(authData.sv ?? 1), serverTime: nowMs };
		});

		if (outcome.kind === 'locked' || outcome.kind === 'ip-limited') {
			throw new HttpsError('resource-exhausted', 'Забагато спроб. Зачекайте', {
				retryAfterMs: outcome.retryAfterMs
			});
		}

		if (outcome.kind === 'fail') {
			await writeAudit({
				actorType: 'teacher',
				actorId: teacherId,
				action: 'login.fail',
				deviceId,
				after: { fails: outcome.fails }
			});
			if (outcome.revoked) {
				await writeSecurityEvent({ type: 'revokedLogin', teacherId, ipHash, count: 1 });
			} else if (outcome.fails >= 10) {
				await writeSecurityEvent({ type: 'lockout', teacherId, ipHash, count: outcome.fails });
			}
			throw new HttpsError('permission-denied', 'Невірний PIN', {
				retryAfterMs: outcome.retryAfterMs
			});
		}

		const token = await getAuth().createCustomToken(`t_${teacherId}`, {
			role: 'teacher',
			tid: teacherId,
			sv: outcome.sv
		});

		const teacherSnap = await firestore.collection('teachers').doc(teacherId).get();
		const teacherData = teacherSnap.data() ?? {};

		await writeAudit({
			actorType: 'teacher',
			actorId: teacherId,
			action: 'login.ok',
			deviceId
		});

		return {
			token,
			serverTime: outcome.serverTime,
			profile: {
				id: teacherId,
				displayName: String(teacherData.displayName ?? teacherId),
				shortName: String(teacherData.shortName ?? teacherId),
				subjects: Array.isArray(teacherData.subjects) ? teacherData.subjects : [],
				profileConfirmedAt: teacherData.profileConfirmedAt ?? null
			}
		};
	}
);

export const confirmProfile = onCall(TEACHER_CALLABLE_OPTS, async (request) => {
	const caller = await requireTeacher(request);
	const ok = Boolean((request.data as { ok?: unknown } | undefined)?.ok);
	const firestore = db();
	if (ok) {
		await firestore.collection('teachers').doc(caller.tid).update({
			profileConfirmedAt: Timestamp.now(),
			updatedAt: Timestamp.now()
		});
		await writeAudit({ actorType: 'teacher', actorId: caller.tid, action: 'profile.confirm' });
	} else {
		await firestore.collection('teachers').doc(caller.tid).update({
			profileNeedsFix: true,
			updatedAt: Timestamp.now()
		});
		await writeAudit({ actorType: 'teacher', actorId: caller.tid, action: 'profile.reportError' });
	}
	return { ok: true };
});
