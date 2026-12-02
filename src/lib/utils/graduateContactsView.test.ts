import { describe, expect, it } from 'vitest';
import type { GraduateContact } from '#lib/schemas/graduateContacts';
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

	it('filters by person category and treats non-graduate entities as linked', () => {
		const mixed: GraduateContact[] = [
			makeContact('master:fedir-tkach', 'Федір Ткач', {
				entityType: 'master',
				entityId: 'fedir-tkach',
				phones: ['+380931110000']
			}),
			makeContact('expert:bohdan-strutynskyi', 'Богдан Струтинський', {
				entityType: 'expert',
				entityId: 'bohdan-strutynskyi',
				telegrams: ['bohdan_s']
			}),
			makeContact('unlinked_guest_1', 'Невідомий Гість', {
				phones: ['+380932220000']
			})
		];

		const mixedDeps: ContactLookupDeps = {
			getPerson: (item) => {
				if (item.entityType === 'master') return { categories: ['master'], nameEn: 'Fedir Tkach' };
				if (item.entityType === 'expert') return { categories: ['expert'], nameEn: 'Bohdan Strutynskyi' };
				return undefined;
			}
		};

		const unlinked = filterAndSortContacts(
			mixed,
			{ filterMode: 'unlinked', masterId: '', queryText: '', sortMode: 'name-asc' },
			mixedDeps
		);
		expect(unlinked.map((c) => c.id)).toEqual(['unlinked_guest_1']);

		const mastersOnly = filterAndSortContacts(
			mixed,
			{ filterMode: 'all', categoryFilter: 'master', masterId: '', queryText: 'fedir', sortMode: 'name-asc' },
			mixedDeps
		);
		expect(mastersOnly.map((c) => c.id)).toEqual(['master:fedir-tkach']);

		const byAtHandle = filterAndSortContacts(
			mixed,
			{ filterMode: 'all', masterId: '', queryText: '@BOHDAN_s', sortMode: 'name-asc' },
			mixedDeps
		);
		expect(byAtHandle.map((c) => c.id)).toEqual(['expert:bohdan-strutynskyi']);

		const byFormattedPhone = filterAndSortContacts(
			mixed,
			{ filterMode: 'all', masterId: '', queryText: '+380 93 111 00 00', sortMode: 'name-asc' },
			mixedDeps
		);
		expect(byFormattedPhone.map((c) => c.id)).toEqual(['master:fedir-tkach']);
	});

	it('filters contacts missing questionnaire (no photo or no enrollment year)', () => {
		const grads: Record<string, { graduationYear: number | null; hasPhoto?: boolean; enrollmentYears?: number[] }> = {
			'g-full': { graduationYear: 2018, hasPhoto: true, enrollmentYears: [2013] },
			'g-no-photo': { graduationYear: 2019, enrollmentYears: [2014] },
			'g-no-enroll': { graduationYear: 2020, hasPhoto: true },
			'g-neither': { graduationYear: null }
		};
		const list: GraduateContact[] = [
			makeContact('g-full', 'Повна Анкета', { graduateId: 'g-full' }),
			makeContact('g-no-photo', 'Без Фото', { graduateId: 'g-no-photo' }),
			makeContact('g-no-enroll', 'Без Вступу', { graduateId: 'g-no-enroll' }),
			makeContact('g-neither', 'Порожня', { graduateId: 'g-neither' }),
			makeContact('master:fedir-tkach', 'Викладач', { entityType: 'master', entityId: 'fedir-tkach' }),
			makeContact('unlinked_1', 'Невідомий', {})
		];
		const res = filterAndSortContacts(
			list,
			{ filterMode: 'no-form', masterId: '', queryText: '', sortMode: 'name-asc' },
			{
				getGraduate: (id) => (id ? grads[id] : undefined),
				getPerson: (item) =>
					item.graduateId
						? { ...grads[item.graduateId], isGraduate: true }
						: item.entityType === 'master'
							? { isGraduate: false, graduationYear: null }
							: undefined
			}
		);
		expect(res.map((c) => c.id)).toEqual(['g-no-enroll', 'g-no-photo', 'g-neither']);
	});
});
