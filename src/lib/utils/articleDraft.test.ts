import { describe, expect, it } from 'vitest';
import { parseArticleDraft, serializeArticleDraft, type ArticleDraft } from './articleDraft';

const text = (title: string) => ({
	title,
	content: 'Текст',
	excerpt: '',
	isPublished: true,
	coverUrl: '',
	videoUrl: '',
	contentFormat: 'markdown' as const,
	externalUrl: '',
	media: []
});
const draft: ArticleDraft = {
	type: 'page',
	category: 'news',
	slug: 'my_page',
	dateMode: 'custom',
	customDateStr: '2026-12-01',
	sortOrderStr: '7',
	differentCovers: false,
	differentVideos: false,
	differentExternalUrls: true,
	mediaItems: [
		{ kind: 'photo', url: 'https://example.com/1.jpg', alt: 'Фото', span: 2 },
		{ kind: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' }
	],
	mediaShape: 'landscape',
	mediaLayout: 'sequence',
	translations: { uk: text('Назва'), en: text('Title') }
};

describe('чернетка статті у файлі', () => {
	it('«зберегти → завантажити» дає той самий стан', () => {
		const loaded = parseArticleDraft(serializeArticleDraft(draft));
		const { translations, ...rest } = draft;
		expect(loaded).toMatchObject(rest);
		expect(loaded.translations?.uk).toEqual({
			...translations.uk,
			media: draft.mediaItems,
			coverUrl: 'https://example.com/1.jpg',
			videoUrl: 'https://youtu.be/dQw4w9WgXcQ'
		});
	});

	it('файл 1.0 не каже нічого про медіа — форма лишає свої', () => {
		const loaded = parseArticleDraft(
			JSON.stringify({ version: '1.0', category: 'news', translations: { uk: { title: 'Стара' } } })
		);
		expect(loaded).toEqual({ category: 'news', translations: { uk: { title: 'Стара' } } });
	});

	it('чужий файл відхиляється цілком', () => {
		expect(() => parseArticleDraft('{"translations":{"uk":{"title":5}}}')).toThrow();
		expect(() => parseArticleDraft('не json')).toThrow();
	});
});
