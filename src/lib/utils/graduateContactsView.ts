import type { GraduateIndexEntry } from '$lib/data/graduates';
import { getGraduateById } from '$lib/data/graduateLookup';
import { getMasterById } from '$lib/data/masters';
import type { GraduateContact } from '$lib/schemas/graduateContacts';
import { graduateMasterIds } from './graduateGalaxy';

export type ContactFilterMode = 'all' | 'phone' | 'telegram' | 'unlinked';
export type ContactSortMode = 'name-asc' | 'name-desc' | 'year-desc' | 'year-asc';

export interface ContactMasterOption {
	id: string;
	name: string;
	count: number;
}

export interface ContactViewFilter {
	filterMode: ContactFilterMode;
	masterId: string;
	queryText: string;
	sortMode: ContactSortMode;
}

export interface ContactLookupDeps {
	getGraduate?: (
		id?: string | null
	) => { graduationYear?: number | null; masters?: GraduateIndexEntry['masters'] } | undefined;
	getMasterName?: (id: string) => string | undefined;
}

const DEFAULT_DEPS: Required<ContactLookupDeps> = {
	getGraduate: (id) => getGraduateById(id),
	getMasterName: (id) => getMasterById(id)?.displayName
};

function compareNamesAsc(a: Pick<GraduateContact, 'name' | 'id'>, b: Pick<GraduateContact, 'name' | 'id'>): number {
	return a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' }) || (a.id ?? '').localeCompare(b.id ?? '');
}

function validGraduationYear(
	item: Pick<GraduateContact, 'graduateId'>,
	getGraduate: Required<ContactLookupDeps>['getGraduate']
): number | null {
	const year = item.graduateId ? getGraduate(item.graduateId)?.graduationYear : undefined;
	return typeof year === 'number' && Number.isFinite(year) ? year : null;
}

/**
 * Повертає перелік майстрів курсу, представлених у завантажених контактах,
 * із кількістю контактів для кожного майстра (за спаданням кількості, далі за абеткою).
 */
export function masterFilterOptions(
	items: readonly GraduateContact[],
	deps: ContactLookupDeps = {}
): ContactMasterOption[] {
	const getGraduate = deps.getGraduate ?? DEFAULT_DEPS.getGraduate;
	const getMasterName = deps.getMasterName ?? DEFAULT_DEPS.getMasterName;
	const counts = new Map<string, number>();

	for (const item of items) {
		const grad = item.graduateId ? getGraduate(item.graduateId) : undefined;
		if (!grad) continue;
		for (const id of new Set(graduateMasterIds(grad))) {
			counts.set(id, (counts.get(id) ?? 0) + 1);
		}
	}

	return [...counts]
		.map(([id, count]) => ({ id, name: getMasterName(id) ?? id, count }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' }));
}

function matchesContactFilter(
	item: GraduateContact,
	filter: Pick<ContactViewFilter, 'filterMode' | 'masterId' | 'queryText'>,
	getGraduate: Required<ContactLookupDeps>['getGraduate']
): boolean {
	if (filter.filterMode === 'phone' && item.phones.length === 0) return false;
	if (filter.filterMode === 'telegram' && item.telegrams.length === 0) return false;
	if (filter.filterMode === 'unlinked' && item.graduateId) return false;

	if (filter.masterId) {
		const grad = item.graduateId ? getGraduate(item.graduateId) : undefined;
		if (!grad || !graduateMasterIds(grad).includes(filter.masterId)) return false;
	}

	const q = filter.queryText.trim().toLowerCase();
	if (!q) return true;

	return (
		item.name.toLowerCase().includes(q) ||
		(item.graduateId ?? '').toLowerCase().includes(q) ||
		item.phones.some((p) => p.toLowerCase().includes(q)) ||
		item.telegrams.some((t) => t.toLowerCase().includes(q)) ||
		(item.note ?? '').toLowerCase().includes(q)
	);
}

/**
 * Фільтрує контакти випускників (канал, майстер курсу, пошук) і сортує за обраним режимом.
 * Контакти без року випуску під час сортування за роками завжди ставляться в кінець переліку.
 */
export function filterAndSortContacts(
	items: readonly GraduateContact[],
	filter: ContactViewFilter,
	deps: ContactLookupDeps = {}
): GraduateContact[] {
	const getGraduate = deps.getGraduate ?? DEFAULT_DEPS.getGraduate;
	const matched = items.filter((item) => matchesContactFilter(item, filter, getGraduate));

	return matched.sort((a, b) => {
		if (filter.sortMode === 'name-asc') return compareNamesAsc(a, b);
		if (filter.sortMode === 'name-desc') return compareNamesAsc(b, a);

		const yearA = validGraduationYear(a, getGraduate);
		const yearB = validGraduationYear(b, getGraduate);
		if (yearA !== null && yearB !== null) {
			const diff = filter.sortMode === 'year-desc' ? yearB - yearA : yearA - yearB;
			return diff || compareNamesAsc(a, b);
		}
		if (yearA !== null) return -1;
		if (yearB !== null) return 1;
		return compareNamesAsc(a, b);
	});
}
