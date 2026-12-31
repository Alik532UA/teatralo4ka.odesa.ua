import { defineSecret } from 'firebase-functions/params';

export const REGION = 'europe-central2';
export const PIN_PEPPER = defineSecret('PIN_PEPPER');

const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true';

/** Спільні параметри для callable-функцій викладача (04 §3.1, §5). */
export const TEACHER_CALLABLE_OPTS = {
	region: REGION,
	maxInstances: 5,
	memory: '256MiB' as const,
	timeoutSeconds: 15,
	enforceAppCheck: !isEmulator
};

/** Спільні параметри для функцій адміністратора (05 §7). */
export const ADMIN_CALLABLE_OPTS = {
	region: REGION,
	maxInstances: 2,
	memory: '256MiB' as const,
	timeoutSeconds: 60,
	enforceAppCheck: !isEmulator
};

/** Отримання pepper для хешування PIN (у емуляторі — локальний тестовий ключ). */
export function getPinPepper(): string {
	const raw = process.env.PIN_PEPPER;
	if (raw && raw.length > 0) return raw;
	if (isEmulator) return 'emulator-only-local-pepper-do-not-use-in-prod';
	throw new Error('PIN_PEPPER secret is not configured');
}
