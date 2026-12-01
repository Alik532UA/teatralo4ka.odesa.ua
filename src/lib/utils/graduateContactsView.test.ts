import { describe, expect, it } from 'vitest';
import type { GraduateContact } from '$lib/schemas/graduateContacts';
import { filterAndSortContacts, masterFilterOptions, type ContactLookupDeps } from './graduateContactsView';

function makeContact(
	id: string,
	name: string,
	overrides: Partial<GraduateContact> = {}
): GraduateContact {
	return {
		id,
		name,
		phones: [],
		hiddenTelegramPhones: [],
		telegrams: [],
		...overrides
	};
}

const MOCK_GRADS: Record<string, { graduationYear: number | null; masters?: (string | { id: string })[] }> = {
	'g-ia': { graduationYear: 2018, masters: ['baturina', { id: 'kolomiets' }] },
	'g-anna': { graduationYear: 2024, masters: ['baturina'] },
	'g-bohdan': { graduationYear: 2018, masters: [{ id: 'kolomiets' }] },
	'g-no-year': { graduationYear: null, masters: ['shevchenko'] }
};

const MOCK_MASTER_NAMES: Record<string, string> = {
	baturina: 'Батуріна Ірина',
	kolomiets: 'Коломієць Олександр',
	shevchenko: 'Шевченко Тарас'
};

const DEPS: ContactLookupDeps = {
	getGraduate: (id) => (id ? MOCK_GRADS[id] : undefined),
	getMasterName: (id) => MOCK_MASTER_NAMES[id]
};

describe('graduateContactsView', () => {
	const sample: GraduateContact[] = [
		makeContact('1', 'Яременко Олег', { graduateId: 'g-ia', phones: ['+380501111111'] }),
		makeContact('2', 'Антонова Марія', { graduateId: 'g-anna', telegrams: ['@anna_m'] }),
		makeContact('3', 'Богдан Іван', { graduateId: 'g-bohdan', phones: ['+380502222222'], note: 'Одеса' }),
		makeContact('4', 'Васильєв Дмитро', { graduateId: 'g-no-year', telegrams: ['@vasyl'] }),
		makeContact('5', 'Без Профілю', { phones: ['+380503333333'] })
	];

	it('masterFilterOptions counts linked graduates per course master sorted by count then name', () => {
		const opts = masterFilterOptions(sample, DEPS);
		expect(opts).toEqual([
			{ id: 'baturina', name: 'Батуріна Ірина', count: 2 },
			{ id: 'kolomiets', name: 'Коломієць Олександр', count: 2 },
			{ id: 'shevchenko', name: 'Шевченко Тарас', count: 1 }
		]);
	});

	it('sorts alphabetically ascending and descending using Ukrainian collation', () => {
		const asc = filterAndSortContacts(
			sample,
			{ filterMode: 'all', masterId: '', queryText: '', sortMode: 'name-asc' },
			DEPS
		);
		expect(asc.map((c) => c.name)).toEqual([
			'Антонова Марія',
			'Без Профілю',
			'Богдан Іван',
			'Васильєв Дмитро',
			'Яременко Олег'
		]);

		const desc = filterAndSortContacts(
			sample,
			{ filterMode: 'all', masterId: '', queryText: '', sortMode: 'name-desc' },
			DEPS
		);
		expect(desc.map((c) => c.name)).toEqual([
			'Яременко Олег',
			'Васильєв Дмитро',
			'Богдан Іван',
			'Без Профілю',
			'Антонова Марія'
		]);
	});

	it('sorts by graduation year desc and asc placing missing years at the end by name', () => {
		const yearDesc = filterAndSortContacts(
			sample,
			{ filterMode: 'all', masterId: '', queryText: '', sortMode: 'year-desc' },
			DEPS
		);
		expect(yearDesc.map((c) => c.id)).toEqual(['2', '3', '1', '5', '4']);

		const yearAsc = filterAndSortContacts(
			sample,
			{ filterMode: 'all', masterId: '', queryText: '', sortMode: 'year-asc' },
			DEPS
		);
		expect(yearAsc.map((c) => c.id)).toEqual(['3', '1', '2', '5', '4']);
	});

	it('filters by course master combined with channel pills and search query', () => {
		const byMaster = filterAndSortContacts(
			sample,
			{ filterMode: 'all', masterId: 'kolomiets', queryText: '', sortMode: 'name-asc' },
			DEPS
		);
		expect(byMaster.map((c) => c.id)).toEqual(['3', '1']);

		const combined = filterAndSortContacts(
			sample,
			{ filterMode: 'phone', masterId: 'kolomiets', queryText: 'одеса', sortMode: 'name-asc' },
			DEPS
		);
		expect(combined.map((c) => c.id)).toEqual(['3']);
	});
});
