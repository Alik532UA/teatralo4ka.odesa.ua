/**
 * Конфігурація ОКРЕМОГО Firebase-проєкту для рейтингової системи ОТШ (05 §5).
 *
 * До затвердження власником бойового ID (OQ-01) тут стоять значення для локального
 * емулятора `demo-ratings`. Запитів до `promo-web-hub` цей модуль не робить ніколи.
 */
export const RATINGS_FIREBASE_CONFIG = {
	apiKey: 'AIzaSyDemoRatingsEmulatorOnlyKey000000000',
	authDomain: 'demo-ratings.firebaseapp.com',
	projectId: 'demo-ratings',
	storageBucket: 'demo-ratings.firebasestorage.app',
	messagingSenderId: '000000000000',
	appId: '1:000000000000:web:0000000000000000000000'
} as const;

/** Публічний site key reCAPTCHA v3 для нового проєкту (замінити після Етапу 0). */
export const RATINGS_APP_CHECK_SITE_KEY = '';

export const RATINGS_REGION = 'europe-central2';

export function isRatingsEmulatorMode(): boolean {
	if (typeof window === 'undefined') return true;
	const envFlag = import.meta.env.VITE_RATINGS_EMULATOR as string | undefined;
	if (envFlag === '1') return true;
	if (envFlag === '0') return false;
	const host = window.location.hostname;
	return host === 'localhost' || host === '127.0.0.1';
}

export const RATINGS_EMULATOR_PORTS = {
	auth: 9196,
	firestore: 8184,
	functions: 5101
} as const;
