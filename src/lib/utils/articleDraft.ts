import { z } from 'zod';
import { ArticleMediaItemSchema } from '#lib/schemas';
import type { ArticleFormData } from '#lib/components/admin/ArticleForm.svelte';
import { coverOf, type ArticleMediaItem } from './articleMedia';

/**
 * Чернетка статті у файлі: усе, що є у формі, і нічого понад те.
 *
 * Файл 1.0 не мав медіа, адреси, порядку й типу, і після його завантаження порожній
 * перелік знімків стирав обкладинку. Тому відсутнє поле означає «у файлі цього
 * немає», а не «порожньо»: форма лишає своє.
 */
type Translations = ArticleFormData['translations'];

export interface ArticleDraft
	extends Pick<ArticleFormData, 'category' | 'slug' | 'dateMode' | 'mediaShape' | 'mediaLayout'> {
	type: ArticleFormData['contentType'];
	customDateStr: string;
	sortOrderStr: string;
	differentCovers: boolean;
	differentVideos: boolean;
	differentExternalUrls: boolean;
	mediaItems: ArticleMediaItem[];
	translations: Translations;
}

const TranslationSchema = z
	.object({
		title: z.string(),
		content: z.string(),
		excerpt: z.string(),
		isPublished: z.boolean(),
		coverUrl: z.string(),
		videoUrl: z.string(),
		contentFormat: z.enum(['markdown', 'html']),
		externalUrl: z.string(),
		media: z.array(ArticleMediaItemSchema)
	})
	.partial();

const ArticleDraftSchema = z
	.object({
		type: z.enum(['article', 'page', 'page_project']),
		category: z.string(),
		slug: z.string(),
		dateMode: z.enum(['createdAt', 'updatedAt', 'custom', 'hidden']),
		customDateStr: z.string(),
		sortOrderStr: z.string(),
		differentCovers: z.boolean(),
		differentVideos: z.boolean(),
		differentExternalUrls: z.boolean(),
		mediaItems: z.array(ArticleMediaItemSchema),
		mediaShape: z.enum(['square', 'portrait', 'landscape']),
		mediaLayout: z.enum(['column', 'sequence']),
		translations: z.object({ uk: TranslationSchema, en: TranslationSchema }).partial()
	})
	.partial();

export type LoadedArticleDraft = z.infer<typeof ArticleDraftSchema>;

/**
 * Перелік медіа — в обох перекладах, а перше фото й перше відео ще й у старих
 * полях: `coverUrl` читають картка переліку, сповіщення про гарячу новину й списки
 * адмінки, і всі вони знають про одну обкладинку.
 */
export function withMedia(translations: Translations, media: readonly ArticleMediaItem[]): Translations {
	const filled = media.filter((m) => m.url.trim() !== '');
	const own = () => ({
		media: filled.map((m) => ({ ...m })),
		coverUrl: coverOf(filled)?.url ?? '',
		videoUrl: filled.find((m) => m.kind === 'video')?.url ?? ''
	});
	return { uk: { ...translations.uk, ...own() }, en: { ...translations.en, ...own() } };
}

export function serializeArticleDraft(draft: ArticleDraft, now = new Date()): string {
	const translations = withMedia(draft.translations, draft.mediaItems);
	return JSON.stringify(
		{ ...draft, translations, version: '1.1', exportedAt: now.toISOString() },
		null,
		2
	);
}

/** Кидає, якщо файл — не чернетка: форма тоді не змінюється зовсім. */
export function parseArticleDraft(text: string): LoadedArticleDraft {
	return ArticleDraftSchema.parse(JSON.parse(text));
}
