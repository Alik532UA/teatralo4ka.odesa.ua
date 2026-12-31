/**
 * Чисті (без залежностей від firebase-admin / firebase-functions) утиліти безпеки.
 * Використовуються як у Cloud Functions, так і в `scripts/ratings/check-functions.mjs`.
 */

export const MAX_LOCK_SEC = 900; // 15 хвилин (04 §3.1)
export const MAX_CLIENT_CLOCK_SKEW_MS = 5 * 60 * 1000; // +5 хвилин допуск годинника клієнта (F-04)

/**
 * Обмежує клієнтський timestamp `t` значенням `serverNowMs + MAX_CLIENT_CLOCK_SKEW_MS`,
 * щоб пристрій із годинником у майбутньому не блокував правки інших пристроїв через LWW.
 */
export function clampClientTimestamp(
	clientTs: number,
	serverNowMs: number,
	maxSkewMs: number = MAX_CLIENT_CLOCK_SKEW_MS
): { effectiveTs: number; clamped: boolean } {
	if (!Number.isFinite(clientTs) || clientTs < 0) {
		return { effectiveTs: serverNowMs, clamped: true };
	}
	if (clientTs > serverNowMs + maxSkewMs) {
		return { effectiveTs: serverNowMs, clamped: true };
	}
	return { effectiveTs: clientTs, clamped: false };
}

/** Порівняння двох результатів семестру за значеннями полів (незалежно від порядку ключів Firestore). */
export function sameSemesterResult(
	a: { state?: string; inputsCount?: number; value?: number; reason?: string; rawGrade?: number } | null | undefined,
	b: { state?: string; inputsCount?: number; value?: number; reason?: string; rawGrade?: number } | null | undefined
): boolean {
	if (!a && !b) return true;
	if (!a || !b) return false;
	return (
		a.state === b.state &&
		a.inputsCount === b.inputsCount &&
		a.value === b.value &&
		a.reason === b.reason &&
		a.rawGrade === b.rawGrade
	);
}

/** Експоненційна затримка після невдалих спроб PIN: 1, 2, 4, …, 900 с (04 §3.1). */
export function computeBackoffSec(fails: number): number {
	if (!Number.isFinite(fails) || fails <= 0) return 0;
	return Math.min(2 ** (Math.floor(fails) - 1), MAX_LOCK_SEC);
}

/** Перевірка, що рядок є безпечним ID документа Firestore (без `/`, `\`, `.`, `..`, `__.*__`). */
export function isSafeDocId(value: unknown, maxLen = 120): value is string {
	if (typeof value !== 'string') return false;
	const trimmed = value.trim();
	return (
		trimmed.length > 0 &&
		trimmed.length <= maxLen &&
		!/[\\/]/.test(trimmed) &&
		trimmed !== '.' &&
		trimmed !== '..' &&
		!/^__.*__$/.test(trimmed)
	);
}

/**
 * Безпечне визначення IP клієнта: беремо `rawRequest.ip`, а за його відсутності —
 * крайній правий елемент `x-forwarded-for` (доданий проксі), а не підроблюваний перший.
 */
export function extractClientIp(rawRequest?: {
	ip?: string;
	headers?: Record<string, string | string[] | undefined>;
}): string {
	if (typeof rawRequest?.ip === 'string' && rawRequest.ip.trim()) {
		return rawRequest.ip.trim().slice(0, 64);
	}
	const xff = rawRequest?.headers?.['x-forwarded-for'];
	const raw = Array.isArray(xff) ? xff[xff.length - 1] : xff;
	if (typeof raw === 'string' && raw.trim()) {
		const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
		if (parts.length > 0) return parts[parts.length - 1].slice(0, 64);
	}
	return 'unknown';
}
