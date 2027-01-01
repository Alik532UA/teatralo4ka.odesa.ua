import { beforeEach, describe, expect, it, vi } from 'vitest';

// Лічильник читань Firestore по колекціях: точкове оновлення не має чіпати клітинки й записи.
const reads: string[] = [];

vi.mock('firebase/firestore', () => ({
	collection: (_db: unknown, name: string) => ({ kind: 'collection', name }),
	doc: (_db: unknown, col: string, id: string) => ({ kind: 'doc', name: `${col}/${id}` }),
	where: () => ({}),
	limit: () => ({}),
	orderBy: () => ({}),
	query: (col: { name: string }) => ({ kind: 'query', name: col.name }),
	getDoc: async (ref: { name: string }) => {
		reads.push(ref.name);
		return { exists: () => false, data: () => ({}) };
	},
	getDocs: async (q: { name: string }) => {
		reads.push(q.name);
		return { docs: [] };
	}
}));

vi.mock('../firebase/client.ts', () => ({
	getRatingsFirebase: () => ({ db: {} })
}));

const { AdminRatingsStore } = await import('../admin/adminStore.svelte.ts');

const HEAVY = ['cells', 'enrollments', 'groups', 'assignments', 'conflicts', 'subjects', 'securityEvents'];

describe('AdminRatingsStore: точкові оновлення замість повного перечитування', () => {
	beforeEach(() => {
		reads.length = 0;
	});

	it('loadAll читає весь рік, зокрема клітинки та записи', async () => {
		await new AdminRatingsStore().loadAll();
		expect(reads).toContain('cells');
		expect(reads).toContain('enrollments');
	});

	it('refreshYear читає лише рік, налаштування карток і журнал', async () => {
		await new AdminRatingsStore().refreshYear();
		expect([...reads].sort()).toEqual(['audit', 'settings/cards', 'years/2026-2027']);
	});

	it('refreshTeachers читає лише викладачів і журнал', async () => {
		await new AdminRatingsStore().refreshTeachers();
		expect([...reads].sort()).toEqual(['audit', 'teachers']);
	});

	it('refreshBackups читає лише резервні копії й журнал', async () => {
		await new AdminRatingsStore().refreshBackups();
		expect([...reads].sort()).toEqual(['audit', 'backups']);
	});

	it('жоден з refresh* не читає важкі колекції', async () => {
		const store = new AdminRatingsStore();
		await store.refreshYear();
		await store.refreshTeachers();
		await store.refreshBackups();
		for (const name of HEAVY) expect(reads).not.toContain(name);
	});
});
