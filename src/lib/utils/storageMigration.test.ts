import { afterEach, describe, expect, it, vi } from 'vitest';
import { getStorageKey } from '../config/storage';

function memoryStorage(seed: Record<string, string> = {}): Storage {
	const values = new Map(Object.entries(seed));
	return {
		get length() {
			return values.size;
		},
		key: (index) => [...values.keys()][index] ?? null,
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => values.set(key, String(value)),
		removeItem: (key) => values.delete(key),
		clear: () => values.clear()
	};
}

async function migrateWith(store: Storage) {
	vi.resetModules();
	vi.stubGlobal('window', { localStorage: store });
	return (await import('./storageMigration')).migrateStorageKeys;
}

describe('one-time legacy storage migration', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.resetModules();
	});

	it('copies legacy values without deleting keys that may belong to a neighbour', async () => {
		const store = memoryStorage({ theme: 'dark', homeSettings: '{"title":"School"}' });
		const migrate = await migrateWith(store);

		migrate();

		expect(store.getItem(getStorageKey('theme'))).toBe('dark');
		expect(store.getItem(getStorageKey('homeSettings'))).toBe('{"title":"School"}');
		expect(store.getItem('theme')).toBe('dark');
		expect(store.getItem('homeSettings')).toBe('{"title":"School"}');
		expect(store.getItem(getStorageKey('__migrated'))).toBe('true');
	});

	it('preserves a newer prefixed value and does not migrate again', async () => {
		const store = memoryStorage({ theme: 'light', [getStorageKey('theme')]: 'dark' });
		const migrate = await migrateWith(store);

		migrate();
		store.setItem('theme', 'neighbour update');
		migrate();

		expect(store.getItem(getStorageKey('theme'))).toBe('dark');
		expect(store.getItem('theme')).toBe('neighbour update');
	});
});
