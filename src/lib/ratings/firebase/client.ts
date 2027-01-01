import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
	browserLocalPersistence,
	browserSessionPersistence,
	connectAuthEmulator,
	getAuth,
	indexedDBLocalPersistence,
	setPersistence,
	type Auth
} from 'firebase/auth';
import {
	clearIndexedDbPersistence,
	connectFirestoreEmulator,
	getFirestore,
	initializeFirestore,
	memoryLocalCache,
	persistentLocalCache,
	persistentMultipleTabManager,
	terminate,
	type Firestore
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, type Functions } from 'firebase/functions';
import {
	isRatingsEmulatorMode,
	RATINGS_APP_CHECK_SITE_KEY,
	RATINGS_EMULATOR_PORTS,
	RATINGS_FIREBASE_CONFIG,
	RATINGS_REGION
} from './ratingsConfig.ts';

const APP_NAME = 'ratings';

export interface RatingsFirebaseBundle {
	app: FirebaseApp;
	auth: Auth;
	db: Firestore;
	functions: Functions;
	offlineSupported: boolean;
}

let cached: RatingsFirebaseBundle | null = null;
let emulatorsConnected = false;
let appliedPersistenceMode: 'session' | 'local' = 'local';

/**
 * Лінива ініціалізація іменованого Firebase-застосунку `ratings` (05 §5).
 * Повністю ізольована від основного `promo-web-hub` застосунку сайту.
 */
export function getRatingsFirebase(): RatingsFirebaseBundle {
	if (cached) return cached;

	const existing = getApps().find((a) => a.name === APP_NAME);
	const app = existing ?? initializeApp(RATINGS_FIREBASE_CONFIG, APP_NAME);

	const auth = getAuth(app);
	let db: Firestore;
	let offlineSupported = true;

	try {
		db = initializeFirestore(app, {
			localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
		});
	} catch {
		try {
			db = getFirestore(app);
		} catch {
			db = initializeFirestore(app, { localCache: memoryLocalCache() });
			offlineSupported = false;
		}
	}

	const functions = getFunctions(app, RATINGS_REGION);
	const useEmulator = isRatingsEmulatorMode();

	if (useEmulator && !emulatorsConnected && typeof window !== 'undefined') {
		connectAuthEmulator(auth, `http://127.0.0.1:${RATINGS_EMULATOR_PORTS.auth}`, {
			disableWarnings: true
		});
		connectFirestoreEmulator(db, '127.0.0.1', RATINGS_EMULATOR_PORTS.firestore);
		connectFunctionsEmulator(functions, '127.0.0.1', RATINGS_EMULATOR_PORTS.functions);
		emulatorsConnected = true;
	} else if (!useEmulator && RATINGS_APP_CHECK_SITE_KEY && typeof window !== 'undefined') {
		// reCAPTCHA не знає localhost. SDK надрукує в консолі debug-токен, який
		// власник один раз додає в App Check; у продакшн-збірці рядка немає.
		if (import.meta.env.DEV) {
			(self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
		}
		initializeAppCheck(app, {
			provider: new ReCaptchaEnterpriseProvider(RATINGS_APP_CHECK_SITE_KEY),
			isTokenAutoRefreshEnabled: true
		});
	}

	cached = { app, auth, db, functions, offlineSupported };
	return cached;
}

export async function applySessionPersistence(sharedDevice: boolean): Promise<void> {
	const desired: 'session' | 'local' = sharedDevice ? 'session' : 'local';
	if (appliedPersistenceMode === desired) return;
	const { auth } = getRatingsFirebase();
	if (sharedDevice) {
		await setPersistence(auth, browserSessionPersistence);
		appliedPersistenceMode = 'session';
		return;
	}
	try {
		await setPersistence(auth, indexedDBLocalPersistence);
	} catch {
		await setPersistence(auth, browserLocalPersistence);
	}
	appliedPersistenceMode = 'local';
}

/** Очищення локального кешу Firestore при виході на чужому пристрої (04 §3.2, §6). */
export async function wipeRatingsLocalCache(): Promise<void> {
	if (!cached) return;
	const { db, app } = cached;
	cached = null;
	emulatorsConnected = false;
	appliedPersistenceMode = 'local';
	try {
		await terminate(db);
		await clearIndexedDbPersistence(db);
	} catch {
		// Якщо IndexedDB недоступний або інша вкладка відкрита — ігноруємо без падіння.
	}
	try {
		await deleteApp(app);
	} catch {
		// Ігноруємо помилку повторного видалення застосунку.
	}
}
