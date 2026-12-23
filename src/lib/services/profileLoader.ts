import { deleteDoc, doc, getDoc, setDoc, writeBatch, type DocumentReference } from 'firebase/firestore';
import { db } from '../firebase/config';
import type { UserProfile } from '../controllers/auth.svelte';
import { errorLogger } from './errorLogger';
import { normalizeProfile, projectIdsFor } from './userProfile';

/**
 * Профіль того, хто ввійшов: документ за UID, а якщо доступу в ньому немає — ще й
 * запрошення за поштою.
 *
 * Доступ за поштою надає керівник, коли людини в його переліку немає. Таких
 * випадків два: перший вхід і повернення після відкликання. У другому профіль за
 * UID уже існує, тільки порожній, — і зупинятися на ньому означало б «доступ
 * надано», а зайти не можна.
 *
 * Відмови читання — попередження, а не помилка: правила можуть законно відмовити.
 * Усе йде через логер, бо текст відмови Firestore містить адресу запису, а логер її
 * маскує (SECURITY-v9 § 10).
 */
export async function loadUserProfile(uid: string, email: string | null): Promise<UserProfile | null> {
	const uidRef = doc(db, 'users', uid);
	const own = await readRaw(uidRef, 'профіль за UID недоступний');
	const profile = normalizeProfile(own);
	const hasAccess = profile && (profile.isSuperAdmin === true || projectIdsFor(profile).length > 0);
	if (hasAccess || !email) return profile;

	const emailRef = doc(db, 'users', email.toLowerCase());
	const invitation = await readRaw(emailRef, 'профіль за email недоступний');
	const granted = normalizeProfile(invitation);
	if (!granted) return profile;

	if (!profile) {
		await migrate(uidRef, emailRef, granted);
		return granted;
	}
	if (projectIdsFor(granted).length === 0) return profile;
	const restored = await restoreAccess(uidRef, emailRef, granted, invitation);
	return restored ? { ...profile, projects: granted.projects } : profile;
}

async function readRaw(
	ref: DocumentReference,
	warning: string
): Promise<Record<string, unknown> | undefined> {
	try {
		const snap = await getDoc(ref);
		return snap.exists() ? snap.data() : undefined;
	} catch (e) {
		errorLogger.logWarning(warning, { component: 'auth' }, e);
		return undefined;
	}
}

/** Перший вхід: профіль переїздить з адреси пошти на UID. */
async function migrate(uidRef: DocumentReference, emailRef: DocumentReference, profile: UserProfile) {
	try {
		// `projectIds` обчислюється перед записом: правила звіряються саме з ним, і
		// профіль старої схеми без цього поля отримує відмову ПРАВИЛА.
		await setDoc(uidRef, { ...profile, projectIds: projectIdsFor(profile) });
		await deleteDoc(emailRef);
	} catch (e) {
		// Це вже error: наступний вхід повторить усе те саме, а документ міг
		// лишитися у двох місцях.
		logFailure(e);
	}
}

/**
 * Повернення після відкликання. Одним записом, бо правило вимагає, щоб запрошення
 * зникло разом із перенесенням: залишене, воно повертало б доступ і після
 * наступного відкликання.
 *
 * `isSuperAdmin` звідси не береться ніколи.
 */
async function restoreAccess(
	uidRef: DocumentReference,
	emailRef: DocumentReference,
	granted: UserProfile,
	invitation: Record<string, unknown> | undefined
): Promise<boolean> {
	try {
		const batch = writeBatch(db);
		batch.update(uidRef, {
			projects: granted.projects,
			projectIds: projectIdsFor(granted),
			lastModifiedProject: invitation?.lastModifiedProject,
			createdAt: invitation?.createdAt
		});
		batch.delete(emailRef);
		await batch.commit();
		return true;
	} catch (e) {
		logFailure(e);
		return false;
	}
}

function logFailure(e: unknown) {
	errorLogger.logError(e instanceof Error ? e : new Error(String(e)), {
		component: 'auth-migration'
	});
}
