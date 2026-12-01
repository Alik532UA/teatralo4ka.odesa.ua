import { SvelteMap } from 'svelte/reactivity';
import { browser } from '$app/environment';
import { firestore } from '$lib/firebase/lazy';
import { ADMIN_CONTACTS_LIMIT } from '$lib/firebase/queryLimits';
import { GraduateContactSchema, type ContactSource, type GraduateContact } from '$lib/schemas/graduateContacts';
import { errorLogger } from '$lib/services/errorLogger';
import { rethrowFriendly } from '$lib/services/firebaseErrors';
import { canViewGraduateContacts, normalizeProfile } from '$lib/services/userProfile';
import type { User } from 'firebase/auth';

const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';

export interface SaveGraduateContactInput {
	existingId?: string;
	graduateId?: string;
	name: string;
	phones: string[];
	hiddenTelegramPhones?: string[];
	telegrams: string[];
	note?: string;
	source?: ContactSource;
}

class GraduateContactsService {
	viewerUid = $state<string | null>(null);
	viewerEmail = $state<string | null>(null);
	canView = $state(false);
	authResolved = $state(false);

	private listening = false;
	private cache = new SvelteMap<string, GraduateContact | null>();
	private inFlight = new Map<string, Promise<void>>();

	initViewerListener() {
		if (!browser || this.listening) return;
		this.listening = true;
		void this.attachAuthListener();
	}

	private async attachAuthListener() {
		try {
			const { auth, db, doc, getDoc, onAuthStateChanged } = await firestore();
			onAuthStateChanged(auth, async (user: User | null) => {
				if (!user) {
					this.viewerUid = null;
					this.viewerEmail = null;
					this.canView = false;
					this.authResolved = true;
					this.cache.clear();
					return;
				}
				this.viewerUid = user.uid;
				this.viewerEmail = user.email ?? null;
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
					errorLogger.logWarning('не вдалося перевірити право на контакти', { component: 'graduate-contacts' }, error);
				}
				this.canView = allowed;
				this.authResolved = true;
			});
		} catch (error) {
			this.authResolved = true;
			errorLogger.logWarning('auth listener для контактів не піднявся', { component: 'graduate-contacts' }, error);
		}
	}

	cachedForGraduate(graduateId: string | null | undefined): GraduateContact | null | undefined {
		if (!graduateId) return undefined;
		return this.cache.get(graduateId);
	}

	async ensureForGraduate(graduateId: string | null | undefined): Promise<void> {
		if (!browser || !graduateId) return;
		this.initViewerListener();
		if (!this.authResolved || !this.canView) return;
		if (this.cache.has(graduateId)) return;
		if (this.inFlight.has(graduateId)) return this.inFlight.get(graduateId);

		const job = (async () => {
			try {
				const { db, doc, getDoc } = await firestore();
				const snap = await getDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', graduateId));
				if (!snap.exists()) {
					this.cache.set(graduateId, null);
					return;
				}
				const parsed = GraduateContactSchema.safeParse({ id: snap.id, ...snap.data() });
				this.cache.set(graduateId, parsed.success ? parsed.data : null);
			} catch (error) {
				errorLogger.logWarning(`контакт ${graduateId} не прочитався`, { component: 'graduate-contacts' }, error);
			} finally {
				this.inFlight.delete(graduateId);
			}
		})();

		this.inFlight.set(graduateId, job);
		return job;
	}

	async listAll(): Promise<GraduateContact[]> {
		const { db, collection, getDocs, limit, query } = await firestore();
		try {
			const snap = await getDocs(
				query(collection(db, 'projects', PROJECT_ID, 'graduateContacts'), limit(ADMIN_CONTACTS_LIMIT))
			);
			const items: GraduateContact[] = [];
			for (const d of snap.docs) {
				const parsed = GraduateContactSchema.safeParse({ id: d.id, ...d.data() });
				if (parsed.success) {
					items.push(parsed.data);
					if (parsed.data.graduateId) this.cache.set(parsed.data.graduateId, parsed.data);
				}
			}
			return items.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
		} catch (error) {
			errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
				component: 'graduate-contacts'
			});
			rethrowFriendly(error);
		}
	}

	private buildDocId(input: SaveGraduateContactInput): string {
		if (input.graduateId?.trim()) return input.graduateId.trim();
		if (input.existingId?.trim() && input.existingId.startsWith('unlinked_')) return input.existingId;
		const slug = input.name
			.trim()
			.toLowerCase()
			.replace(/[^a-zа-яіїєґ0-9]+/gi, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 60);
		return `unlinked_${slug || Date.now()}`;
	}

	async save(input: SaveGraduateContactInput): Promise<GraduateContact> {
		const graduateId = input.graduateId?.trim() || '';
		const targetId = this.buildDocId(input);
		const phones = [...new Set(input.phones.map((p) => p.trim()).filter(Boolean))];
		const phoneSet = new Set(phones);
		const hiddenTelegramPhones = [
			...new Set((input.hiddenTelegramPhones ?? []).map((p) => p.trim()).filter((p) => phoneSet.has(p)))
		];
		const telegrams = [...new Set(input.telegrams.map((t) => t.replace(/^@+/, '').trim()).filter(Boolean))];
		const parsed = GraduateContactSchema.parse({
			id: targetId,
			graduateId,
			name: input.name.trim(),
			phones,
			hiddenTelegramPhones,
			telegrams,
			note: input.note?.trim() ?? '',
			source: input.source ?? 'manual'
		});

		const { auth, db, deleteDoc, doc, serverTimestamp, setDoc } = await firestore();
		const user = auth.currentUser;
		const payload = {
			graduateId: parsed.graduateId ?? '',
			name: parsed.name,
			phones: parsed.phones,
			hiddenTelegramPhones: parsed.hiddenTelegramPhones,
			telegrams: parsed.telegrams,
			note: parsed.note ?? '',
			source: parsed.source ?? 'manual',
			updatedByUid: user?.uid ?? '',
			updatedByEmail: user?.email ?? '',
			updatedAt: serverTimestamp()
		};

		try {
			await setDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', targetId), payload);
			if (input.existingId && input.existingId !== targetId) {
				await deleteDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', input.existingId));
				this.cache.delete(input.existingId);
			}
			const saved: GraduateContact = { ...parsed, id: targetId };
			if (graduateId) this.cache.set(graduateId, saved);
			return saved;
		} catch (error) {
			errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
				component: 'graduate-contacts'
			});
			rethrowFriendly(error);
		}
	}

	async remove(id: string, graduateId?: string): Promise<void> {
		const { db, deleteDoc, doc } = await firestore();
		try {
			await deleteDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', id));
			this.cache.set(id, null);
			if (graduateId) this.cache.set(graduateId, null);
		} catch (error) {
			errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
				component: 'graduate-contacts'
			});
			rethrowFriendly(error);
		}
	}

	async mergeAndSave(input: SaveGraduateContactInput): Promise<GraduateContact> {
		let phones = [...input.phones];
		let hiddenTelegramPhones = [...(input.hiddenTelegramPhones ?? [])];
		let telegrams = [...input.telegrams];
		let note = input.note?.trim() ?? '';
		if (input.graduateId?.trim()) {
			const { db, doc, getDoc } = await firestore();
			const snap = await getDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', input.graduateId.trim()));
			if (snap.exists()) {
				const existing = GraduateContactSchema.safeParse({ id: snap.id, ...snap.data() });
				if (existing.success) {
					phones = [...new Set([...existing.data.phones, ...phones])];
					hiddenTelegramPhones = [...new Set([...existing.data.hiddenTelegramPhones, ...hiddenTelegramPhones])];
					telegrams = [...new Set([...existing.data.telegrams, ...telegrams])];
					if (existing.data.note && note && !existing.data.note.includes(note)) {
						note = `${existing.data.note}; ${note}`;
					} else if (!note && existing.data.note) {
						note = existing.data.note;
					}
				}
			}
		}
		return this.save({ ...input, phones, hiddenTelegramPhones, telegrams, note });
	}
}

export const graduateContactsService = new GraduateContactsService();
