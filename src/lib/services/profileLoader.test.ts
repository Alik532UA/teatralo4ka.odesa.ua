import { beforeEach, describe, expect, it, vi } from 'vitest';

/** База — мапа шляхів. `denied` — шлях, який правила прочитати не дали. */
const base = new Map<string, Record<string, unknown>>();
const denied = new Set<string>();
let commitFails = false;

vi.mock('../firebase/config', () => ({ db: {} }));
vi.mock('./errorLogger', () => ({ errorLogger: { logWarning: vi.fn(), logError: vi.fn() } }));
vi.mock('firebase/firestore', () => ({
	doc: (_db: unknown, ...path: string[]) => path.join('/'),
	getDoc: async (path: string) => {
		if (denied.has(path)) throw new Error('permission-denied');
		return { exists: () => base.has(path), data: () => base.get(path) };
	},
	setDoc: async (path: string, data: Record<string, unknown>) => void base.set(path, data),
	deleteDoc: async (path: string) => void base.delete(path),
	writeBatch: () => {
		const steps: (() => void)[] = [];
		return {
			update: (path: string, data: object) =>
				steps.push(() => base.set(path, { ...base.get(path), ...data })),
			delete: (path: string) => steps.push(() => base.delete(path)),
			commit: async () => {
				if (commitFails) throw new Error('permission-denied');
				for (const step of steps) step();
			}
		};
	}
}));

const { loadUserProfile } = await import('./profileLoader');

const access = (role: string) => ({ teatralo4ka: { role, permissions: { canEditArticles: true } } });
const EMAIL = 'users/a@b.c';

beforeEach(() => {
	base.clear();
	denied.clear();
	commitFails = false;
});

describe('loadUserProfile', () => {
	it('перший вхід переносить запрошення з пошти на UID', async () => {
		base.set(EMAIL, { projects: access('assistant') });
		const profile = await loadUserProfile('u1', 'A@b.c');
		expect(profile?.projects.teatralo4ka.role).toBe('assistant');
		expect(base.get('users/u1')).toMatchObject({ projectIds: ['teatralo4ka'] });
		expect(base.has(EMAIL)).toBe(false);
	});

	it('відкликали → надали знову → вхід дає роль', async () => {
		base.set('users/u1', { projects: {}, projectIds: [], createdAt: 1 });
		base.set(EMAIL, { projects: access('moderator'), lastModifiedProject: 'teatralo4ka', createdAt: 2 });
		const profile = await loadUserProfile('u1', 'a@b.c');
		expect(profile?.projects.teatralo4ka.role).toBe('moderator');
		expect(base.get('users/u1')).toMatchObject({ projectIds: ['teatralo4ka'], createdAt: 2 });
		expect(base.has(EMAIL)).toBe(false);
	});

	it('не бере із запрошення прав супер-адміністратора', async () => {
		base.set('users/u1', { projects: {}, isSuperAdmin: false });
		base.set(EMAIL, { projects: access('assistant'), isSuperAdmin: true });
		const profile = await loadUserProfile('u1', 'a@b.c');
		expect(profile?.isSuperAdmin).toBe(false);
		expect(base.get('users/u1')?.isSuperAdmin).toBe(false);
	});

	it('не показує доступ, якого база не записала', async () => {
		base.set('users/u1', { projects: {} });
		base.set(EMAIL, { projects: access('assistant') });
		commitFails = true;
		expect((await loadUserProfile('u1', 'a@b.c'))?.projects).toEqual({});
	});

	it('чинний профіль запрошення не шукає', async () => {
		base.set('users/u1', { projects: access('admin') });
		base.set(EMAIL, { projects: access('assistant') });
		expect((await loadUserProfile('u1', 'a@b.c'))?.projects.teatralo4ka.role).toBe('admin');
		expect(base.has(EMAIL)).toBe(true);
	});

	it('відмова читання — це «профілю немає», а не падіння', async () => {
		denied.add('users/u1').add(EMAIL);
		expect(await loadUserProfile('u1', 'a@b.c')).toBeNull();
	});
});
