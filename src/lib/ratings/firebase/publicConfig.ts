/**
 * Публічний веб-конфіг бойового проєкту `teatralo4ka` (D-22). У цьому файлі лише значення:
 * `security.test.ts` дозволяє в ньому веб-ключ Firebase, тому логіці тут не місце.
 *
 * Веб-ключ не є секретом — він приїжджає в браузер разом із бандлом. Доступ до даних
 * обмежують правила Firestore, claims і App Check.
 */
export const RATINGS_PUBLIC_CONFIG = {
	apiKey: 'AIzaSyAkBJliTScx_Sg4hO4iRWKywUd5-KtfOlI',
	authDomain: 'teatralo4ka.firebaseapp.com',
	projectId: 'teatralo4ka',
	storageBucket: 'teatralo4ka.firebasestorage.app',
	messagingSenderId: '661183368030',
	appId: '1:661183368030:web:8ba80548f5f303e2075dcf'
};
