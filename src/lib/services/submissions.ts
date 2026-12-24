import { ADMIN_NEW_SUBMISSIONS_LIMIT } from '#lib/firebase/queryLimits';
import { firestore } from '#lib/firebase/lazy';
import { errorLogger } from './errorLogger';
import { rethrowFriendly } from './firebaseErrors';
import {
	GraduateSubmissionSchema,
	packSubmissionLists,
	unpackSubmissionLists,
	type GraduateSubmission,
	type SubmissionStatus
} from '#lib/schemas/submissions';

export {
	SUBMISSION_DEPARTMENT_LABELS,
	extractNameFromRawText,
	formatSubmissionAsProfileJson,
	formatSubmissionAsText,
	formatSubmissionDate
} from './submissionFormatters';

const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';

function cleanValue(value: unknown): unknown {
	if (value === undefined) return undefined;
	if (typeof value === 'string') {
		const trimmed = value.trim();
		return trimmed === '' ? undefined : trimmed;
	}
	if (Array.isArray(value)) {
		const cleaned = value.map(cleanValue).filter((item) => item !== undefined);
		return cleaned.length === 0 ? undefined : cleaned;
	}
	if (value !== null && typeof value === 'object') {
		return stripEmpty(value as Record<string, unknown>);
	}
	return value;
}

export function stripEmpty<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(obj)) {
		const cleaned = cleanValue(value);
		if (cleaned !== undefined) out[key] = cleaned;
	}
	return out;
}

/**
 * Надіслати нову анкету випускника або учня до Firestore.
 */
export async function submitQuestionnaire(
	raw: Omit<GraduateSubmission, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<string> {
	const parsed = GraduateSubmissionSchema.parse({
		...raw,
		status: 'new'
	});

	const {
		id: _id,
		createdAt: _c,
		updatedAt: _u,
		moderatorNote: _m,
		...rest
	} = parsed;

	const clean = stripEmpty({
		...rest,
		status: 'new'
	});

	const { db, addDoc, collection, serverTimestamp } = await firestore();
	try {
		const ref = await addDoc(collection(db, 'projects', PROJECT_ID, 'submissions'), {
			...packSubmissionLists(clean),
			createdAt: serverTimestamp()
		});
		return ref.id;
	} catch (error) {
		errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
			component: 'submissions'
		});
		rethrowFriendly(error);
	}
}

export interface SubmissionsPageResult {
	items: GraduateSubmission[];
	nextCursor: unknown | null;
	hasMore: boolean;
}

/**
 * Отримати сторінку поданих анкет для адмін-панелі з курсорною пагінацією.
 */
export async function listSubmissionsPage(options: {
	pageSize?: number;
	cursor?: unknown;
} = {}): Promise<SubmissionsPageResult> {
	const pageSize = Math.max(1, Math.min(200, options.pageSize ?? 100));
	const { db, collection, getDocs, limit, orderBy, query, startAfter } = await firestore();
	try {
		const constraints = [
			orderBy('createdAt', 'desc'),
			...(options.cursor ? [startAfter(options.cursor)] : [])
		];
		const snap = await getDocs(
			query(collection(db, 'projects', PROJECT_ID, 'submissions'), ...constraints, limit(pageSize + 1))
		);
		const hasMore = snap.docs.length > pageSize;
		const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
		const items: GraduateSubmission[] = [];
		for (const docSnap of pageDocs) {
			const res = GraduateSubmissionSchema.safeParse({
				id: docSnap.id,
				...unpackSubmissionLists(docSnap.data())
			});
			if (res.success) {
				items.push(res.data);
			} else {
				errorLogger.logWarning(
					'Skipping invalid submission doc',
					{ component: 'submissions' },
					`${docSnap.id}: ${res.error.issues.map((i) => i.message).join('; ')}`
				);
			}
		}
		return {
			items,
			nextCursor: hasMore ? pageDocs[pageDocs.length - 1] ?? null : null,
			hasMore
		};
	} catch (error) {
		errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
			component: 'submissions'
		});
		rethrowFriendly(error);
	}
}

/** Скільки заявок чекають на розгляд — для головної адмінки; рахує до стелі. */
export async function countNewSubmissions(): Promise<number> {
	const { db, collection, getDocs, limit, query, where } = await firestore();
	const snap = await getDocs(
		query(
			collection(db, 'projects', PROJECT_ID, 'submissions'),
			where('status', '==', 'new'),
			limit(ADMIN_NEW_SUBMISSIONS_LIMIT)
		)
	);
	return snap.size;
}

/**
 * Отримати першу сторінку поданих анкет (обгортка сумісності).
 */
export async function listSubmissions(): Promise<GraduateSubmission[]> {
	const { items } = await listSubmissionsPage({ pageSize: 200 });
	return items;
}

/**
 * Оновити статус заявки та коментар модератора.
 */
export async function updateSubmissionStatus(
	id: string,
	status: SubmissionStatus,
	moderatorNote?: string
): Promise<void> {
	const { db, doc, serverTimestamp, updateDoc } = await firestore();
	try {
		await updateDoc(doc(db, 'projects', PROJECT_ID, 'submissions', id), {
			status,
			moderatorNote: moderatorNote?.trim() ?? '',
			updatedAt: serverTimestamp()
		});
	} catch (error) {
		errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
			component: 'submissions'
		});
		rethrowFriendly(error);
	}
}

/** Зберегти лише нотатку модератора: статус заявки лишається, яким є в базі. */
export async function updateSubmissionNote(id: string, moderatorNote: string): Promise<void> {
	const { db, doc, serverTimestamp, updateDoc } = await firestore();
	try {
		await updateDoc(doc(db, 'projects', PROJECT_ID, 'submissions', id), {
			moderatorNote: moderatorNote.trim(),
			updatedAt: serverTimestamp()
		});
	} catch (error) {
		errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
			component: 'submissions'
		});
		rethrowFriendly(error);
	}
}

/**
 * Видалити спам або помилкову заявку.
 */
export async function deleteSubmission(id: string): Promise<void> {
	const { db, deleteDoc, doc } = await firestore();
	try {
		await deleteDoc(doc(db, 'projects', PROJECT_ID, 'submissions', id));
	} catch (error) {
		errorLogger.logError(error instanceof Error ? error : new Error(String(error)), {
			component: 'submissions'
		});
		rethrowFriendly(error);
	}
}
