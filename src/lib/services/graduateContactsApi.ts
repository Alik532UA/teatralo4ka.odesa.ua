import { firestore } from '#lib/firebase/lazy';
import { ADMIN_CONTACTS_PAGE_SIZE } from '#lib/firebase/queryLimits';
import { normalizeGraduateContact, type GraduateContact } from '#lib/schemas/graduateContacts';
import { errorLogger } from '#lib/services/errorLogger';
import { rethrowFriendly } from '#lib/services/firebaseErrors';
import {
	buildContactDocId,
	mergeContactInputs,
	prepareValidatedContact,
	type SaveGraduateContactInput
} from '#lib/utils/graduateContactMerge';

const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';
const BATCH_WRITE_LIMIT = 400;
const READ_CHUNK_SIZE = 15;

export interface GraduateContactsPageResult {
	items: GraduateContact[];
	nextCursor: unknown | null;
	hasMore: boolean;
}

function buildPayload(
	saved: GraduateContact,
	userUid: string,
	userEmail: string,
	timestampToken: unknown
) {
	return {
		graduateId: saved.graduateId ?? '',
		...(saved.entityType ? { entityType: saved.entityType } : {}),
		entityId: saved.entityId ?? '',
		name: saved.name,
		phones: saved.phones,
		hiddenTelegramPhones: saved.hiddenTelegramPhones,
		telegrams: saved.telegrams,
		note: saved.note ?? '',
		source: saved.source ?? 'manual',
		updatedByUid: userUid,
		updatedByEmail: userEmail,
		updatedAt: timestampToken
	};
}

export async function fetchGraduateContactById(graduateId: string): Promise<GraduateContact | null> {
	const { db, doc, getDoc } = await firestore();
	const snap = await getDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', graduateId));
	if (!snap.exists()) return null;
	return normalizeGraduateContact({ id: snap.id, ...snap.data() });
}

export async function listGraduateContactsPage(
	options: { pageSize?: number; cursor?: unknown } = {}
): Promise<GraduateContactsPageResult> {
	const pageSize = Math.max(1, Math.min(500, options.pageSize ?? ADMIN_CONTACTS_PAGE_SIZE));
	const { db, collection, getDocs, limit, orderBy, query, startAfter } = await firestore();
	try {
		const constraints = [
			orderBy('name'),
			...(options.cursor ? [startAfter(options.cursor)] : [])
		];
		const snap = await getDocs(
			query(
				collection(db, 'projects', PROJECT_ID, 'graduateContacts'),
				...constraints,
				limit(pageSize + 1)
			)
		);
		const hasMore = snap.docs.length > pageSize;
		const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
		const items: GraduateContact[] = [];
		for (const d of pageDocs) {
			const normalized = normalizeGraduateContact({ id: d.id, ...d.data() });
			if (normalized) items.push(normalized);
		}
		return {
			items,
			nextCursor: hasMore ? (pageDocs[pageDocs.length - 1] ?? null) : null,
			hasMore
		};
	} catch (error) {
		errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
			component: 'graduate-contacts'
		});
		rethrowFriendly(error);
	}
}

export async function saveGraduateContactDoc(
	input: SaveGraduateContactInput
): Promise<GraduateContact> {
	const targetId = buildContactDocId(input);
	const { auth, db, deleteDoc, doc, getDoc, serverTimestamp, setDoc } = await firestore();

	let effectiveInput = input;
	const hasEntityRef = Boolean((input.entityType && input.entityId?.trim()) || input.graduateId?.trim());
	// Якщо створюється новий запис чи прив'язується незіставлений до людини, яка вже має картку — об'єднуємо дані.
	if (input.existingId !== targetId && hasEntityRef) {
		try {
			const targetSnap = await getDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', targetId));
			if (targetSnap.exists()) {
				const existing = normalizeGraduateContact({ id: targetSnap.id, ...targetSnap.data() });
				if (existing) effectiveInput = mergeContactInputs(existing, input);
			}
		} catch (error) {
			errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
				component: 'graduate-contacts'
			});
			rethrowFriendly(error);
		}
	}

	const saved = prepareValidatedContact(targetId, effectiveInput);
	const user = auth.currentUser;
	const payload = buildPayload(saved, user?.uid ?? '', user?.email ?? '', serverTimestamp());

	try {
		await setDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', targetId), payload);
		if (input.existingId && input.existingId !== targetId) {
			await deleteDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', input.existingId));
		}
		return saved;
	} catch (error) {
		errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
			component: 'graduate-contacts'
		});
		rethrowFriendly(error);
	}
}

export async function deleteGraduateContactDoc(id: string): Promise<void> {
	const { db, deleteDoc, doc } = await firestore();
	try {
		await deleteDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', id));
	} catch (error) {
		errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
			component: 'graduate-contacts'
		});
		rethrowFriendly(error);
	}
}

export async function mergeAndSaveGraduateContactDoc(
	input: SaveGraduateContactInput
): Promise<GraduateContact> {
	let mergedInput = input;
	const lookupId =
		(input.entityType && input.entityId?.trim()) || input.graduateId?.trim()
			? buildContactDocId(input)
			: input.existingId?.trim();
	if (lookupId) {
		try {
			const existing = await fetchGraduateContactById(lookupId);
			if (existing) mergedInput = mergeContactInputs(existing, input);
		} catch (error) {
			errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
				component: 'graduate-contacts'
			});
			rethrowFriendly(error);
		}
	}
	return saveGraduateContactDoc(mergedInput);
}

export interface ContactsImportResult {
	saved: number;
	contacts: GraduateContact[];
	/** Номери рядків (від 1), які не пройшли перевірку. Без імен і телефонів. */
	skipped: number[];
}

/**
 * Імпорт пачкою. Рядок, який не проходить перевірку, пропускається сам, а не
 * скасовує решту: рядки однієї людини додаються по черзі, і зайвим стає лише той,
 * після якого картка перестала бути дійсною.
 */
export async function importGraduateContactsBatch(
	inputs: SaveGraduateContactInput[],
	onProgress?: (done: number, total: number) => void
): Promise<ContactsImportResult> {
	if (inputs.length === 0) return { saved: 0, contacts: [], skipped: [] };

	const { auth, db, doc, getDoc, serverTimestamp, writeBatch } = await firestore();
	const user = auth.currentUser;
	const uid = user?.uid ?? '';
	const email = user?.email ?? '';

	const rows = inputs.map((item) => ({ item, id: buildContactDocId(item) }));
	const linkedIds = [...new Set(rows.map((row) => row.id))].filter(
		(id) => !id.startsWith('unlinked_')
	);
	const existingById = new Map<string, GraduateContact>();
	try {
		for (let i = 0; i < linkedIds.length; i += READ_CHUNK_SIZE) {
			const chunk = linkedIds.slice(i, i + READ_CHUNK_SIZE);
			const snaps = await Promise.all(
				chunk.map((id) => getDoc(doc(db, 'projects', PROJECT_ID, 'graduateContacts', id)))
			);
			for (const snap of snaps) {
				if (!snap.exists()) continue;
				const existing = normalizeGraduateContact({ id: snap.id, ...snap.data() });
				if (existing) existingById.set(snap.id, existing);
			}
		}

		const contactById = new Map<string, GraduateContact>();
		const skipped: number[] = [];
		rows.forEach(({ id, item }, index) => {
			const before = contactById.get(id) ?? existingById.get(id);
			try {
				const merged = before ? mergeContactInputs(before, item) : item;
				contactById.set(id, prepareValidatedContact(id, merged));
			} catch {
				skipped.push(index + 1);
			}
		});
		const entries = [...contactById].map(([id, contact]) => ({ id, contact }));

		let done = 0;
		const ts = serverTimestamp();
		for (let i = 0; i < entries.length; i += BATCH_WRITE_LIMIT) {
			const slice = entries.slice(i, i + BATCH_WRITE_LIMIT);
			const batch = writeBatch(db);
			for (const { id, contact } of slice) {
				batch.set(
					doc(db, 'projects', PROJECT_ID, 'graduateContacts', id),
					buildPayload(contact, uid, email, ts)
				);
			}
			await batch.commit();
			done += slice.length;
			onProgress?.(done, entries.length);
		}

		return { saved: done, contacts: entries.map((e) => e.contact), skipped };
	} catch (error) {
		errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
			component: 'graduate-contacts'
		});
		rethrowFriendly(error);
	}
}
