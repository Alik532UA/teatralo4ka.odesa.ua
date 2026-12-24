import { Timestamp } from 'firebase/firestore';
import { ZodError } from 'zod';
import { parseArticleDraft, type LoadedArticleDraft } from '#lib/utils/articleDraft';
import { addArticle } from './admin-articles';
import type { Article } from './articles';
import { friendlyError } from './firebaseErrors';

type NewArticle = Parameters<typeof addArticle>[0];

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Дата показу з файлу. `new Date('2026-02-31')` мовчки дає березень, а не помилку,
 * тому дата звіряється із записом; межі — ті, що в `firestore.rules`.
 */
function customDate(text: string | undefined): Timestamp {
	const date = new Date(`${text}T00:00:00Z`);
	const valid =
		!Number.isNaN(date.getTime()) &&
		date.toISOString().slice(0, 10) === text &&
		date.getTime() > Date.UTC(1990, 0, 1) &&
		date.getTime() < Date.now() + YEAR_MS;
	if (!valid) throw friendlyError('admin.content.importBadDate', { date: text ?? '' });
	return Timestamp.fromDate(date);
}

function sortOrder(text: string | undefined): number | undefined {
	if (!text?.trim()) return undefined;
	if (!/^\d{1,4}$/.test(text.trim())) throw friendlyError('admin.content.importBadField', { field: 'sortOrderStr' });
	return Number(text);
}

function parseFile(text: string): LoadedArticleDraft {
	try {
		return parseArticleDraft(text);
	} catch (error) {
		const field = error instanceof ZodError ? error.issues[0]?.path.join('.') : '';
		throw field
			? friendlyError('admin.content.importBadField', { field })
			: friendlyError('admin.content.importNotDraft');
	}
}

/** Чернетка з файлу → нова стаття; непридатний файл кидає зрозумілу причину. */
export function articleFromDraftFile(text: string): NewArticle {
	const draft = parseFile(text);
	if (!draft.translations) throw friendlyError('admin.content.importNotDraft');

	const empty = { title: '', content: '', isPublished: false };
	const translations: Article['translations'] = {
		uk: { ...empty, ...draft.translations.uk },
		en: { ...empty, ...draft.translations.en }
	};
	if (!translations.uk.title.trim() && !translations.en.title.trim()) {
		throw friendlyError('admin.content.importNoTitle');
	}

	const type = draft.type ?? 'article';
	const slug = draft.slug?.trim() ?? '';
	if (slug && !/^[a-z0-9_]{1,100}$/.test(slug)) throw friendlyError('admin.content.importBadField', { field: 'slug' });
	if (!slug && type !== 'article') throw friendlyError('admin.pages.slugRequired');

	const dateMode = draft.dateMode ?? 'createdAt';
	return {
		category: draft.category || 'news',
		slug,
		dateMode,
		customDate: dateMode === 'custom' ? customDate(draft.customDateStr) : null,
		sortOrder: sortOrder(draft.sortOrderStr),
		translations,
		author: '',
		type,
		mediaShape: draft.mediaShape,
		mediaLayout: draft.mediaLayout
	};
}

export interface ImportResult {
	loaded: number;
	/** Файли, з яких нічого не записано, і чому. */
	failed: { file: string; reason: string }[];
}

/** Файли незалежні: непридатний пропускається, решта записується. */
export async function importDraftFiles(files: Iterable<Pick<File, 'name' | 'text'>>): Promise<ImportResult> {
	const result: ImportResult = { loaded: 0, failed: [] };
	for (const file of files) {
		try {
			await addArticle(articleFromDraftFile(await file.text()));
			result.loaded++;
		} catch (error) {
			result.failed.push({ file: file.name, reason: error instanceof Error ? error.message : String(error) });
		}
	}
	return result;
}
