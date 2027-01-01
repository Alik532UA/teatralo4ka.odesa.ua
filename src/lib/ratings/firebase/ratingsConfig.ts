import { session } from '#lib/services/storage';
import { RATINGS_PUBLIC_CONFIG } from './publicConfig.ts';
import ratingsTarget from './ratings-target.json' with { type: 'json' };

/**
 * Конфігурація ОКРЕМОГО Firebase-проєкту театральної школи `teatralo4ka` (05 §5, D-22).
 * Запитів до `promo-web-hub` цей модуль не робить ніколи.
 *
 * Локальна розробка й тести (емулятори) працюють лише з demo-проєктом і вигаданими
 * ключами, щоб жоден dev-запуск не зачепив бойові дані.
 */
const EMULATOR_PROJECT_ID = 'demo-ratings';
const BACKEND_KEY = 'ratings-backend';
const emulatorProjectOverride =
	typeof import.meta !== 'undefined' && import.meta.env?.VITE_RATINGS_PROJECT_ID
		? String(import.meta.env.VITE_RATINGS_PROJECT_ID)
		: undefined;

function emulatorConfig(projectId: string): typeof RATINGS_PUBLIC_CONFIG {
	return {
		apiKey: 'AIzaSyDemoRatingsEmulatorOnlyKey000000000',
		authDomain: `${projectId}.firebaseapp.com`,
		projectId,
		storageBucket: `${projectId}.firebasestorage.app`,
		messagingSenderId: '000000000000',
		appId: '1:000000000000:web:0000000000000000000000'
	};
}

export const RATINGS_FIREBASE_CONFIG = isRatingsEmulatorMode()
	? emulatorConfig(emulatorProjectOverride || EMULATOR_PROJECT_ID)
	: RATINGS_PUBLIC_CONFIG;

/**
 * Публічний site key reCAPTCHA Enterprise (Google Cloud Fraud Defense) проєкту `teatralo4ka`,
 * домен teatralo4ka.odesa.ua. Класичний reCAPTCHA v3 в App Check застарів; секретний ключ
 * для Enterprise-провайдера не потрібен.
 */
export const RATINGS_APP_CHECK_SITE_KEY = '6LcRk1YuAAAAABkbq6EjckF4kDRJvf_GC4nNHhyV';

export const RATINGS_REGION = ratingsTarget.region;
export const RATINGS_FUNCTIONS_ORIGIN = `https://${ratingsTarget.region}-${ratingsTarget.projectId}.cloudfunctions.net`;

export function isRatingsEmulatorMode(): boolean {
	if (typeof window === 'undefined') return true;
	const envFlag = import.meta.env.VITE_RATINGS_EMULATOR as string | undefined;
	if (envFlag === '1') return true;
	if (envFlag === '0') return false;
	return isLocalHost() && !isRatingsLiveFromDev();
}

function isLocalHost(): boolean {
	const host = window.location.hostname;
	return host === 'localhost' || host === '127.0.0.1';
}

/*
 * Перемикач «емулятор / справжня база» для локальної розробки.
 *
 * Типове — емулятор. Вибір «справжня база» живе в `sessionStorage`, тобто лише в
 * цій вкладці: нова вкладка знову працює з емулятором. У продакшн-збірці
 * (`import.meta.env.DEV === false`) і в E2E (`VITE_RATINGS_EMULATOR=1`) гілки немає.
 */
export function canSwitchRatingsBackend(): boolean {
	return (
		import.meta.env.DEV === true &&
		typeof window !== 'undefined' &&
		!import.meta.env.VITE_RATINGS_EMULATOR &&
		isLocalHost()
	);
}

export function isRatingsLiveFromDev(): boolean {
	return canSwitchRatingsBackend() && session.get(BACKEND_KEY) === 'live';
}

/** Застосунок Firebase створюється раз на сторінку, тому після зміни — перезавантаження. */
export function setRatingsLiveFromDev(live: boolean): void {
	if (live) session.set(BACKEND_KEY, 'live');
	else session.remove(BACKEND_KEY);
	window.location.reload();
}

/**
 * Черга незбережених оцінок: із емулятора вона не сміє потрапити в бойову базу,
 * хоч адреса сторінки та id викладачів можуть збігатися.
 */
export function ratingsOutboxName(): string {
	return isRatingsLiveFromDev() ? 'ratings-outbox-live' : 'ratings-outbox';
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
