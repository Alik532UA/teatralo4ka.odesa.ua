import ratingsTarget from './ratings-target.json' with { type: 'json' };

/**
 * Конфігурація ОКРЕМОГО Firebase-проєкту для рейтингової системи ОТШ (05 §5).
 *
 * До затвердження власником бойового ID (OQ-01) тут стоять значення для локального
 * емулятора `demo-ratings`. Запитів до `promo-web-hub` цей модуль не робить ніколи.
 */
const emulatorProjectOverride =
	typeof import.meta !== 'undefined' && import.meta.env?.VITE_RATINGS_PROJECT_ID
		? String(import.meta.env.VITE_RATINGS_PROJECT_ID)
		: undefined;
const activeProjectId = emulatorProjectOverride || ratingsTarget.projectId;

export const RATINGS_FIREBASE_CONFIG = {
	apiKey: 'AIzaSyDemoRatingsEmulatorOnlyKey000000000',
	authDomain: `${activeProjectId}.firebaseapp.com`,
	projectId: activeProjectId,
	storageBucket: `${activeProjectId}.firebasestorage.app`,
	messagingSenderId: '000000000000',
	appId: '1:000000000000:web:0000000000000000000000'
} as const;

/** Публічний site key reCAPTCHA v3 для нового проєкту (замінити після Етапу 0). */
export const RATINGS_APP_CHECK_SITE_KEY = '';

export const RATINGS_REGION = ratingsTarget.region;
export const RATINGS_FUNCTIONS_ORIGIN = `https://${ratingsTarget.region}-${ratingsTarget.projectId}.cloudfunctions.net`;

export function isRatingsEmulatorMode(): boolean {
	if (typeof window === 'undefined') return true;
	const envFlag = import.meta.env.VITE_RATINGS_EMULATOR as string | undefined;
	if (envFlag === '1') return true;
	if (envFlag === '0') return false;
	const host = window.location.hostname;
	return host === 'localhost' || host === '127.0.0.1';
}

function readPort(envVal: unknown, fallback: number): number {
	const n = Number(envVal);
	return Number.isInteger(n) && n > 0 && n < 65536 ? n : fallback;
}

export const RATINGS_EMULATOR_PORTS = {
	auth: readPort(typeof import.meta !== 'undefined' ? import.meta.env?.VITE_RATINGS_EMU_AUTH_PORT : undefined, 9196),
	firestore: readPort(typeof import.meta !== 'undefined' ? import.meta.env?.VITE_RATINGS_EMU_FS_PORT : undefined, 8184),
	functions: readPort(typeof import.meta !== 'undefined' ? import.meta.env?.VITE_RATINGS_EMU_FN_PORT : undefined, 5101)
} as const;
