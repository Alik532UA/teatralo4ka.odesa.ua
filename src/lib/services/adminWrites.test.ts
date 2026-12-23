import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addMessages, init } from 'svelte-i18n';
import uk from '#lib/i18n/locales/uk.json';

/**
 * Записи адмінки поверх того, що змінилося, поки сторінка була відкрита, і
 * читання, яке не вдалося. База — мапа шляхів.
 */
type Doc = Record<string, unknown>;
const base = new Map<string, Doc>();
let offline = false;

const read = (path: string) => {
	if (offline) throw Object.assign(new Error('offline'), { code: 'unavailable' });
	return { exists: () => base.has(path), data: () => base.get(path), id: path.split('/').pop() };
};
/** `translations.uk.isPublished` міняє одне поле, як у Firestore. */
const update = (path: string, patch: Doc) => {
	const next = { ...base.get(path) };
	for (const [key, value] of Object.entries(patch)) {
		const keys = key.split('.');
		let at = next;
		for (const k of keys.slice(0, -1)) at = at[k] = { ...(at[k] as Doc) };
		at[keys.at(-1)!] = value;
	}
	base.set(path, next);
};
const sdk = {
	db: {},
	auth: { currentUser: { uid: 'u', email: 'a@b.c', getIdTokenResult: async () => ({ claims: { role: 'superadmin' } }) } },
	doc: (_db: unknown, ...path: string[]) => path.join('/'),
	collection: (_db: unknown, ...path: string[]) => path.join('/'),
	getDoc: async (path: string) => read(path),
	getDocs: async () => ({ empty: true, docs: [] }),
	query: (path: string) => path,
	setDoc: vi.fn(async (path: string, data: Doc) => void base.set(path, data)),
	runTransaction: async (_db: unknown, body: (tx: unknown) => Promise<unknown>) =>
		body({
			get: async (path: string) => read(path),
			set: (path: string, data: Doc) => base.set(path, data),
			update
		}),
	writeBatch: () => {
		const steps: [string, Doc][] = [];
		return {
			set: (path: string, data: Doc) => steps.push([path, data]),
			commit: async () => steps.forEach(([path, data]) => base.set(path, data))
		};
	},
	serverTimestamp: () => moment(99),
	deleteField: () => undefined,
	orderBy: () => null,
	where: () => null,
	limit: () => null,
	Timestamp: { fromDate: (d: Date) => moment(d.getTime()) }
};
const moment = (ms: number) => ({ ms, nanoseconds: 0, toMillis: () => ms });

vi.mock('firebase/firestore', () => sdk);
vi.mock('../firebase/config', () => ({ db: sdk.db, auth: sdk.auth }));
vi.mock('#lib/firebase/lazy', () => ({ firestore: async () => sdk, firebaseAuth: async () => sdk.auth }));
vi.mock('./errorLogger', () => ({ errorLogger: { logWarning: vi.fn(), logError: vi.fn() } }));

const { addArticle, setArticlePublished, updateArticle } = await import('./admin-articles');
const { changeNewsOverrides, getNewsOverrides, getNewsOverridesStrict } = await import('./newsOverrides');
const { getHomeSettings } = await import('./settings');
const { importGraduateContactsBatch } = await import('./graduateContactsApi');
const { withHidden } = await import('../utils/newsOverrides');

const ARTICLES = 'projects/teatralo4ka/articles';
const OVERRIDES = 'projects/teatralo4ka/settings/newsOverrides';
const translation = (content: string, isPublished = false) => ({ title: 'Т', content, isPublished });

addMessages('uk', uk);
void init({ fallbackLocale: 'uk', initialLocale: 'uk' });

/** Проміжок між збереженнями одного документа перевіряє інший механізм — тут різні `id`. */
let id = '';
let n = 0;
beforeEach(() => {
	base.clear();
	offline = false;
	id = `a${++n}`;
	sdk.setDoc.mockClear();
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('статті', () => {
	it('«опублікувати» не повертає старого тексту', async () => {
		base.set(`${ARTICLES}/${id}`, {
			translations: { uk: translation('новий текст із бази'), en: translation('en', true) }
		});
		const translations = await setArticlePublished(id, 'uk', true);
		expect(translations.uk).toEqual(translation('новий текст із бази', true));
		expect(base.get(`${ARTICLES}/${id}`)).toMatchObject({
			isPublished: true,
			translations: { uk: { content: 'новий текст із бази', isPublished: true } }
		});
	});

	it('сторінка лишається опублікованою, доки опублікована друга мова', async () => {
		base.set(`${ARTICLES}/${id}`, {
			translations: { uk: translation('uk', true), en: translation('en', true) }
		});
		await setArticlePublished(id, 'uk', false);
		expect(base.get(`${ARTICLES}/${id}`)?.isPublished).toBe(true);
	});

	const mine = () => ({ translations: { uk: translation('моє'), en: translation('') } });

	it('чуже збереження між відкриттям і записом — конфлікт, а не тиха заміна', async () => {
		base.set(`${ARTICLES}/${id}`, { updatedAt: moment(20), translations: { uk: translation('чуже') } });
		await expect(updateArticle(id, mine(), moment(10))).rejects.toMatchObject({ key: 'error.conflict' });
		expect(base.get(`${ARTICLES}/${id}`)).toMatchObject({ translations: { uk: { content: 'чуже' } } });

		await updateArticle(id, mine());
		expect(base.get(`${ARTICLES}/${id}`)).toMatchObject({ translations: { uk: { content: 'моє' } } });
	});

	it('без чужих змін і в старій статті без мітки запис проходить', async () => {
		base.set(`${ARTICLES}/${id}`, { updatedAt: moment(10) });
		await updateArticle(id, mine(), moment(10));
		base.set(`${ARTICLES}/${id}-old`, {});
		await updateArticle(`${id}-old`, mine(), null);
		expect(base.get(`${ARTICLES}/${id}-old`)?.title).toBe('Т');
	});

	it('нова стаття зберігає вибрану форму фото', async () => {
		await addArticle({
			category: 'news',
			author: '',
			dateMode: 'createdAt',
			mediaShape: 'landscape',
			mediaLayout: 'sequence',
			...mine()
		});
		expect(sdk.setDoc.mock.calls[0][1]).toMatchObject({ mediaShape: 'landscape', mediaLayout: 'sequence' });
	});
});

describe('збій читання', () => {
	it('адмінці — помилка, відвідувачеві — типовий вигляд', async () => {
		offline = true;
		expect(await getHomeSettings()).toBeNull();
		await expect(getHomeSettings({ strict: true })).rejects.toThrow('offline');
		expect(await getNewsOverrides()).toEqual({ hidden: [], replacedBy: {} });
		await expect(getNewsOverridesStrict()).rejects.toThrow('offline');
	});

	it('«документа немає» помилкою не є', async () => {
		expect(await getHomeSettings({ strict: true })).toBeNull();
		expect(await getNewsOverridesStrict()).toEqual({ hidden: [], replacedBy: {} });
	});

	it('приховування додається до того, що вже приховано в базі', async () => {
		base.set(OVERRIDES, { hidden: ['one', 'two'], replacedBy: {} });
		const next = await changeNewsOverrides((now) => withHidden(now, 'three', true));
		expect(next.hidden).toEqual(['one', 'two', 'three']);
		expect(base.get(OVERRIDES)).toMatchObject({ hidden: ['one', 'two', 'three'] });
	});

	it('без звʼязку приховування нічого не пише', async () => {
		base.set(OVERRIDES, { hidden: ['one'], replacedBy: {} });
		offline = true;
		await expect(changeNewsOverrides((now) => withHidden(now, 'two', true))).rejects.toThrow();
		expect(base.get(OVERRIDES)).toEqual({ hidden: ['one'], replacedBy: {} });
	});
});

describe('імпорт контактів', () => {
	const row = (entityId: string, phones: string[]) => ({
		entityType: 'graduate' as const,
		entityId,
		name: 'Тест',
		phones,
		telegrams: []
	});
	const phones = (count: number) => Array.from({ length: count }, (_, i) => `+38000000${1000 + i}`);

	it('поганий рядок пропускається, решта записується', async () => {
		const result = await importGraduateContactsBatch([
			row('one', phones(1)),
			row('two', phones(11)),
			row('three', phones(2))
		]);
		expect(result).toMatchObject({ saved: 2, skipped: [2] });
		expect([...base.keys()].filter((key) => key.includes('graduateContacts'))).toHaveLength(2);
	});

	it('рядки однієї людини зливаються, доки картка дійсна', async () => {
		const result = await importGraduateContactsBatch([
			row('one', phones(9)),
			row('one', ['+380999999991', '+380999999992']),
			row('one', ['+380999999993'])
		]);
		expect(result).toMatchObject({ saved: 1, skipped: [2] });
		expect(result.contacts[0].phones).toHaveLength(10);
	});
});
