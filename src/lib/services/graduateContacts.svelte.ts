import { SvelteMap } from 'svelte/reactivity';
import { browser } from '$app/env';
import { firestore } from '#lib/firebase/lazy';
import type { GraduateContact } from '#lib/schemas/graduateContacts';
import { errorLogger } from '#lib/services/errorLogger';
import {
	deleteGraduateContactDoc,
	fetchGraduateContactById,
	importGraduateContactsBatch,
	listGraduateContactsPage,
	mergeAndSaveGraduateContactDoc,
	saveGraduateContactDoc,
	type GraduateContactsPageResult
} from '#lib/services/graduateContactsApi';
import {
	hasPrivateContactsViewerHint,
	setPrivateContactsViewerHint
} from '#lib/services/privateContactsVisibility.svelte';
import { canViewGraduateContacts, normalizeProfile } from '#lib/services/userProfile';
import type { SaveGraduateContactInput } from '#lib/utils/graduateContactMerge';
import type { User } from 'firebase/auth';

export type { GraduateContactsPageResult, SaveGraduateContactInput };

const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';

class GraduateContactsService {
	viewerUid = $state<string | null>(null);
	viewerEmail = $state<string | null>(null);
	canView = $state(false);
	authResolved = $state(false);

	private listening = false;
	private cache = new SvelteMap<string, GraduateContact | null>();
	private inFlight = new Map<string, Promise<void>>();
	private allJob: Promise<void> | null = null;

	/**
	 * Синхронізує права переглядача зі стану `authService` в адмінці, щоб
	 * уникати дублюючого `onAuthStateChanged` і зайвих читань `users/{uid}`.
	 */
	applyViewerAuth(uid: string | null, email: string | null, allowed: boolean) {
		const identityChanged = this.viewerUid !== uid || this.canView !== allowed;
		if (identityChanged) {
			this.cache.clear();
			this.inFlight.clear();
			this.allJob = null;
		}
		this.viewerUid = uid;
		this.viewerEmail = email;
		this.canView = Boolean(uid && allowed);
		this.authResolved = true;
		setPrivateContactsViewerHint(this.canView);
	}

	initViewerListener(options: { force?: boolean } = {}) {
		if (!browser) return;
		if (this.listening || (this.authResolved && this.viewerUid !== null)) return;
		if (!options.force && !hasPrivateContactsViewerHint()) {
			// Анонімним відвідувачам публічних сторінок SDK Firebase не піднімаємо.
			this.canView = false;
			this.authResolved = true;
			return;
		}
		this.listening = true;
		void this.attachAuthListener();
	}

	private async attachAuthListener() {
		try {
			const { auth, db, doc, getDoc, onAuthStateChanged } = await firestore();
			onAuthStateChanged(auth, async (user: User | null) => {
				if (!user) {
					this.applyViewerAuth(null, null, false);
					return;
				}
				let allowed = false;
				try {
					const snap = await getDoc(doc(db, 'users', user.uid));
					if (snap.exists()) {
						allowed = canViewGraduateContacts(normalizeProfile(snap.data()), PROJECT_ID);
					} else if (user.email) {
						const emailSnap = await getDoc(doc(db, 'users', user.email.toLowerCase()));
						if (emailSnap.exists()) {
							allowed = canViewGraduateContacts(normalizeProfile(emailSnap.data()), PROJECT_ID);
						}
					}
				} catch (error) {
					errorLogger.logWarning(
						'не вдалося перевірити право на контакти',
						{ component: 'graduate-contacts' },
						error
					);
				}
				this.applyViewerAuth(user.uid, user.email ?? null, allowed);
			});
		} catch (error) {
			this.authResolved = true;
			errorLogger.logWarning(
				'auth listener для контактів не піднявся',
				{ component: 'graduate-contacts' },
				error
			);
		}
	}

	cachedForDoc(docId: string | null | undefined): GraduateContact | null | undefined {
		if (!docId) return undefined;
		return this.cache.get(docId);
	}

	cachedForGraduate(graduateId: string | null | undefined): GraduateContact | null | undefined {
		return this.cachedForDoc(graduateId);
	}

	async ensureForDoc(docId: string | null | undefined): Promise<void> {
		if (!browser || !docId) return;
		this.initViewerListener();
		if (!this.authResolved || !this.canView) return;
		if (this.cache.has(docId)) return;
		if (this.inFlight.has(docId)) return this.inFlight.get(docId);

		const job = (async () => {
			try {
				const contact = await fetchGraduateContactById(docId);
				this.cache.set(docId, contact);
			} catch (error) {
				errorLogger.logWarning(
					`контакт ${docId} не прочитався`,
					{ component: 'graduate-contacts' },
					error
				);
			} finally {
				this.inFlight.delete(docId);
			}
		})();

		this.inFlight.set(docId, job);
		return job;
	}

	async ensureForGraduate(graduateId: string | null | undefined): Promise<void> {
		return this.ensureForDoc(graduateId);
	}

	private cacheContact(contact: GraduateContact) {
		if (contact.id) this.cache.set(contact.id, contact);
		if (contact.graduateId) this.cache.set(contact.graduateId, contact);
	}

	async listPage(options: { pageSize?: number; cursor?: unknown } = {}): Promise<GraduateContactsPageResult> {
		const res = await listGraduateContactsPage(options);
		for (const item of res.items) {
			this.cacheContact(item);
		}
		return res;
	}

	/** Уся база один раз за сеанс: щоб звірити контакт із заявки з будь-яким записом. */
	loadAll(): Promise<void> {
		this.allJob ??= (async () => {
			let cursor: unknown;
			do {
				cursor = (await this.listPage({ cursor })).nextCursor;
			} while (cursor);
		})().catch((error) => {
			this.allJob = null;
			errorLogger.logWarning('база контактів не прочиталась цілком', { component: 'graduate-contacts' }, error);
		});
		return this.allJob;
	}

	/** Усе прочитане за сеанс, без повторів (запис лежить і за id, і за graduateId). */
	get known(): GraduateContact[] {
		return [...this.cache.values()].filter(
			(c, i, all): c is GraduateContact => !!c && all.indexOf(c) === i
		);
	}

	async save(input: SaveGraduateContactInput): Promise<GraduateContact> {
		const saved = await saveGraduateContactDoc(input);
		if (input.existingId && input.existingId !== saved.id) {
			this.cache.delete(input.existingId);
		}
		this.cacheContact(saved);
		return saved;
	}

	async remove(id: string, graduateId?: string): Promise<void> {
		await deleteGraduateContactDoc(id);
		this.cache.set(id, null);
		if (graduateId) this.cache.set(graduateId, null);
	}

	async mergeAndSave(input: SaveGraduateContactInput): Promise<GraduateContact> {
		const saved = await mergeAndSaveGraduateContactDoc(input);
		this.cacheContact(saved);
		return saved;
	}

	async importBatch(
		inputs: SaveGraduateContactInput[],
		onProgress?: (done: number, total: number) => void
	): Promise<{ saved: number; skipped: number[] }> {
		const { saved, contacts, skipped } = await importGraduateContactsBatch(inputs, onProgress);
		for (const contact of contacts) {
			this.cacheContact(contact);
		}
		return { saved, skipped };
	}
}

export const graduateContactsService = new GraduateContactsService();
