import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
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
	auth: { currentUser: { uid: 'u', email: 'a@b.c', getIdTokenResult: async () => ({ claims: { projectId: 'other' } }) } },
	doc: (_db: unknown, ...path: string[]) => path.join('/'),
	collection: (_db: unknown, ...path: string[]) => path.join('/'),
	getDoc: async (path: string) => read(path),
	/** Виконує лише запити за рівністю поля — решті досить порожньої відповіді. */
	getDocs: async ({ path, equals }: { path: string; equals: [string, unknown][] }) => {
		const docs = [...base].filter(
			([key, data]) =>
				equals.length > 0 && key.startsWith(`${path}/`) && equals.every(([field, value]) => data[field] === value)
		);
		return { empty: docs.length === 0, docs: docs.map(([key]) => read(key)) };
	},
	query: (path: string, ...rest: unknown[]) => ({ path, equals: rest.filter(Array.isArray) }),
	updateDoc: async (path: string, patch: Doc) => update(path, patch),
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
	where: (field: string, op: string, value: unknown) => (op === '==' ? [field, value] : null),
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
const settings = await import('./settings');
const { getHomeSettings, updateNewsPageSettings, DEFAULT_NEWS_WIDGET_PAGE } = settings;
const { DEFAULT_HOT_NEWS } = await import('../utils/hotNews');
const { importGraduateContactsBatch } = await import('./graduateContactsApi');
const { withHidden } = await import('../utils/newsOverrides');
const { changedProjects, grantProjectAccess, readableProjects, removeProjectAccess, saveProjectAccess } = await import('./userAccess');
const { importDraftFiles } = await import('./contentImport');
const { updateSubmissionNote } = await import('./submissions');
const { noPermissions } = await import('./userProfile');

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

it('матеріали й налаштування пишуться в проєкт сайту, хоч би що стояло в токені', async () => {
	await addArticle({ category: 'news', author: '', dateMode: 'createdAt', translations: { uk: translation('т'), en: translation('') } });
	await updateNewsPageSettings({ newsWidget: DEFAULT_NEWS_WIDGET_PAGE });
	const paths = [...base.keys()];
	expect(paths).toHaveLength(2);
	expect(paths.filter((path) => !path.startsWith('projects/teatralo4ka/'))).toEqual([]);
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

describe('завантаження чернеток файлами', () => {
	const good = { type: 'article', category: 'news', dateMode: 'custom', customDateStr: '2026-02-28', sortOrderStr: '7' };
	const file = (name: string, data: unknown) => ({
		name,
		text: async () => (typeof data === 'string' ? data : JSON.stringify(data))
	});
	const titled = { uk: { title: 'Назва' } };

	it('придатний файл записується з датою, порядком і повними перекладами', async () => {
		expect(await importDraftFiles([file('a.json', { ...good, translations: titled })])).toEqual({ loaded: 1, failed: [] });
		const [saved] = base.values();
		expect(saved).toMatchObject({
			title: 'Назва',
			sortOrder: 7,
			customDate: { ms: Date.UTC(2026, 1, 28) },
			translations: { uk: { title: 'Назва', content: '', isPublished: false }, en: { title: '', content: '' } }
		});
	});

	it('непридатні файли названі поіменно, з причиною, і нічого не пишуть', async () => {
		const bad: [string, unknown, string][] = [
			['не json', 'текст', 'importNotDraft'],
			['чужий файл', { kind: 'teatralo4ka-news-batch', items: [] }, 'importNotDraft'],
			['без назви', { ...good, translations: { uk: { content: 'т' } } }, 'importNoTitle'],
			['чужий тип', { translations: { uk: { title: 5 } } }, 'translations.uk.title'],
			['адреса', { ...good, slug: 'Моя адреса', translations: titled }, 'slug'],
			['порядок', { ...good, sortOrderStr: '-1', translations: titled }, 'sortOrderStr'],
			...['', 'завтра', '2026-02-31', '1899-01-01', '9999-01-01'].map(
				(date): [string, unknown, string] => [
					`дата ${date}`,
					{ ...good, customDateStr: date, translations: titled },
					'importBadDate'
				]
			)
		];
		const { loaded, failed } = await importDraftFiles([
			...bad.map(([name, data]) => file(name, data)),
			file('добрий', { ...good, translations: titled })
		]);
		expect(loaded).toBe(1);
		expect(base.size).toBe(1);
		expect(failed.map((f) => f.file)).toEqual(bad.map(([name]) => name));
		const texts = uk.admin.content as unknown as Record<string, string>;
		failed.forEach(({ reason }, i) => {
			const [, , expected] = bad[i];
			expect(reason).toContain(texts[expected]?.split('«')[0] ?? expected);
		});
	});
});

it('нотатка модератора зберігається без зміни статусу заявки', async () => {
	const path = 'projects/teatralo4ka/submissions/s1';
	base.set(path, { name: 'Тест', status: 'approved', moderatorNote: 'стара' });
	await updateSubmissionNote('s1', ' нова ');
	expect(base.get(path)).toMatchObject({ name: 'Тест', status: 'approved', moderatorNote: 'нова' });
});

describe('доступи користувачів', () => {
	const DOTTED = 'teatralo4ka.odesa.ua';
	const access = (role: 'admin' | 'moderator' | 'assistant', canEditArticles = false) => ({
		role,
		permissions: { ...noPermissions(), canEditArticles }
	});
	const person = (projects: Doc) => ({ email: 'p@b.c', projects, projectIds: Object.keys(projects) });

	it('зміна одного проєкту не повертає інші до стану на мить відкриття', async () => {
		const opened = { [DOTTED]: access('assistant'), as5: access('assistant') };
		base.set('users/p', person({ [DOTTED]: access('assistant'), as5: access('admin', true), nova: access('moderator') }));
		const stored = await saveProjectAccess('p', opened, { ...opened, [DOTTED]: access('moderator', true) });
		expect(stored).toEqual({ [DOTTED]: access('moderator', true), as5: access('admin', true), nova: access('moderator') });
		expect(base.get('users/p')).toMatchObject({
			projects: stored,
			projectIds: [DOTTED, 'as5', 'nova'],
			lastModifiedProject: DOTTED
		});
	});

	it('той самий проєкт змінили між відкриттям і записом — конфлікт', async () => {
		const opened = { as5: access('assistant') };
		const now = person({ as5: access('moderator') });
		for (const inBase of [now, person({}), undefined]) {
			base.clear();
			if (inBase) base.set('users/p', inBase);
			await expect(saveProjectAccess('p', opened, { as5: access('assistant', true) })).rejects.toMatchObject({
				key: 'admin.users.changedElsewhere'
			});
			expect(base.get('users/p')).toEqual(inBase);
		}
	});

	it('видалення прибирає один проєкт зі свіжої мапи', async () => {
		base.set('users/p', person({ [DOTTED]: access('assistant'), nova: access('moderator') }));
		await removeProjectAccess('p', DOTTED);
		expect(base.get('users/p')).toMatchObject({
			projects: { nova: access('moderator') },
			projectIds: ['nova'],
			lastModifiedProject: DOTTED
		});
	});

	const grant = (isSuperAdmin: boolean, knownId?: string) =>
		grantProjectAccess({
			email: 'p@b.c',
			projectId: 'as5',
			access: access('assistant'),
			knownId,
			grantedBy: { uid: 'u', isSuperAdmin }
		});

	it('людину поза завантаженим переліком доповнюємо, а не замінюємо', async () => {
		// Запрошення за поштою лишилося від першого входу; дійсний — профіль за UID.
		const invitation = person({ nova: access('moderator') });
		for (const id of ['uid1', 'p@b.c']) {
			base.clear();
			base.set('users/p@b.c', invitation);
			base.set(`users/${id}`, { ...person({ nova: access('admin', true) }), name: 'Ім’я', createdAt: 1 });
			await grant(true);
			expect(base.get(`users/${id}`)).toEqual({
				email: 'p@b.c',
				name: 'Ім’я',
				createdAt: 1,
				projects: { nova: access('admin', true), as5: access('assistant') },
				projectIds: ['nova', 'as5'],
				lastModifiedProject: 'as5'
			});
		}
		expect(sdk.setDoc).not.toHaveBeenCalled();
	});

	it('нова людина отримує запрошення за поштою', async () => {
		for (const isSuperAdmin of [true, false]) {
			base.clear();
			await grant(isSuperAdmin);
			expect(base.get('users/p@b.c')).toMatchObject({
				isSuperAdmin: false,
				projects: { as5: access('assistant') },
				projectIds: ['as5'],
				_createdByUid: 'u'
			});
		}
	});

	it('людину з переліку тим часом видалили — документ не відтворюється', async () => {
		await expect(grant(false, 'uid1')).rejects.toMatchObject({ key: 'admin.users.changedElsewhere' });
		expect(base.size).toBe(0);
	});

	it('порядок ключів і стара схема прав не рахуються зміною', () => {
		const legacy = { as5: { role: 'assistant', permissions: { canEdit: true, canCreate: false } } };
		const opened = readableProjects(legacy as never);
		expect(opened.as5.permissions).toMatchObject({
			canEditArticles: true,
			canEditPages: true,
			canCreatePages: false,
			canManageUsers: false
		});
		const { role, permissions } = opened.as5;
		expect(changedProjects(opened, { as5: { permissions, role } })).toEqual([]);
		expect(changedProjects(legacy as never, opened)).toEqual([]);
	});

	it('адміністратор без записаних прапорців керує людьми й налаштуваннями — як у правилах', () => {
		const { admin, off } = readableProjects({
			admin: { role: 'admin', permissions: {} },
			off: { role: 'admin', permissions: { canManageUsers: false } }
		} as never);
		expect(admin.permissions).toMatchObject({ canManageUsers: true, canManageSettings: true, canViewGraduateContacts: false });
		expect(off.permissions.canManageUsers).toBe(false);
	});
});

describe('налаштування і правила Firestore', () => {
	const RULES = readFileSync('firebase/firestore.rules', 'utf8');
	const shape = RULES.split('function isValidSettingsShape')[1].split('\n    }\n')[0];
	const typeOf = (value: unknown) =>
		Array.isArray(value) ? 'list' : value !== null && typeof value === 'object' ? 'map' : typeof value;
	const NAMES: Record<string, string> = { boolean: 'bool' };

	it('правила дозволяють рівно ті ключі й типи, які пише адмінка', async () => {
		const news = settings.DEFAULT_NEWS_WIDGET_PAGE;
		const projects = settings.DEFAULT_PROJECTS_WIDGET_PAGE;
		const gallery = settings.DEFAULT_GALLERY_WIDGET_ABOUT;
		const blocks = settings.DEFAULT_BLOCKS;
		const header = settings.DEFAULT_HEADER_SETTINGS;
		const noMenu = { items: [], sections: [] };
		await settings.updateHomeSettings({
			blocks,
			mobileBlocks: blocks,
			newsWidget: news,
			mobileNewsWidget: news,
			projectsWidget: projects,
			mobileProjectsWidget: projects,
			galleryWidget: gallery,
			mobileGalleryWidget: gallery
		});
		// Шапка пише лише відмінності від типової, тож відмінність має бути в кожному полі.
		await settings.updateHeaderSettings({
			cta: { ...header.cta, visible: false },
			ticker: { ...header.ticker, visible: false },
			debugPanel: { ...header.debugPanel, visible: false },
			headerBar: noMenu,
			navDropdown: noMenu,
			mobileOverlay: noMenu
		});
		await settings.updateNewsPageSettings({ newsWidget: news, mobileNewsWidget: news });
		await settings.updateProjectsPageSettings({ projectsWidget: projects, mobileProjectsWidget: projects });
		await settings.updateAboutPageSettings({ galleryWidget: gallery, mobileGalleryWidget: gallery });
		await settings.updateHotNewsSettings(DEFAULT_HOT_NEWS);
		await changeNewsOverrides((now) => withHidden(now, 'one', true));

		const listed = [...RULES.matchAll(/sid in \[([^\]]+)\]/g)][0][1].match(/\w+/g)!;
		expect([...base.keys()].map((path) => path.split('/').pop()).sort()).toEqual([...listed].sort());
		for (const [path, data] of base) {
			const id = path.split('/').pop()!;
			const rule = shape.split(`sid == '${id}'`)[1]?.split('sid ==')[0] ?? '';
			const keys = /hasOnly\(\[([^\]]+)\]/.exec(rule)?.[1].match(/\w+/g) ?? [];
			expect(keys.sort(), id).toEqual(Object.keys(data).sort());

			const types = Object.fromEntries([...rule.matchAll(/data\.get\('(\w+)', [^)]*\) is (\w+)/g)].map((m) => [m[1], m[2]]));
			const { updatedAt: _, ...fields } = data;
			expect(types, id).toEqual(
				Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, NAMES[typeOf(value)] ?? typeOf(value)]))
			);
		}
	});
});
