import type { GraduateIndexEntry } from '$lib/data/graduates';
import { getGraduateById } from '$lib/data/graduateLookup';
import { getMasterById } from '$lib/data/masters';
import { resolvePersonByRef, type PersonCategory } from '$lib/data/personLookup';
import type { GraduateContact } from '$lib/schemas/graduateContacts';
import { graduateMasterIds } from './graduateGalaxy';

export type ContactFilterMode = 'all' | 'phone' | 'telegram' | 'no-form' | 'unlinked';
export type ContactSortMode = 'name-asc' | 'name-desc' | 'year-desc' | 'year-asc';

export interface ContactMasterOption {
	id: string;
	name: string;
	count: number;
}

export interface ContactViewFilter {
	filterMode: ContactFilterMode;
	categoryFilter?: PersonCategory | '';
	masterId: string;
	queryText: string;
	sortMode: ContactSortMode;
}

export interface ContactLookupDeps {
	getGraduate?: (
		id?: string | null
	) => {
		graduationYear?: number | null;
		masters?: GraduateIndexEntry['masters'];
		hasPhoto?: boolean;
		enrollmentYears?: readonly number[];
	} | undefined;
	getMasterName?: (id: string) => string | undefined;
	getPerson?: (
		item: GraduateContact
	) => {
		isGraduate?: boolean;
		categories?: readonly PersonCategory[];
		graduationYear?: number | null;
		masters?: GraduateIndexEntry['masters'];
		hasPhoto?: boolean;
		enrollmentYears?: readonly number[];
		nameEn?: string;
	} | undefined;
}

const DEFAULT_DEPS: Required<ContactLookupDeps> = {
	getGraduate: (id) => getGraduateById(id),
	getMasterName: (id) => getMasterById(id)?.displayName,
	getPerson: (item) => {
		const person = resolvePersonByRef(item);
		if (!person) return undefined;
		return {
			isGraduate: Boolean(person.graduate),
			categories: person.categories,
			graduationYear: person.graduationYear,
			masters: person.graduate?.masters,
			hasPhoto: person.graduate?.hasPhoto,
			enrollmentYears: person.graduate?.enrollmentYears,
			nameEn: person.nameEn
		};
	}
};

function resolveGradLike(item: GraduateContact, deps: Required<ContactLookupDeps>) {
	return deps.getPerson(item) ?? (item.graduateId ? deps.getGraduate(item.graduateId) : undefined);
}

/**
 * Позначка «Без анкети»: для людини з реєстру випускників/учнів відсутня або
 * аватарка (`hasPhoto`), або рік вступу (`enrollmentYears`). Та сама ознака,
 * що показує кнопку заповнення анкети в `GraduateProfileView`.
 */
export function contactNeedsQuestionnaire(item: GraduateContact, deps: ContactLookupDeps = {}): boolean {
	const merged: Required<ContactLookupDeps> = { ...DEFAULT_DEPS, ...deps };
	const person = merged.getPerson(item);
	if (person?.isGraduate === false) return false;
	const grad = person ?? (item.graduateId ? merged.getGraduate(item.graduateId) : undefined);
	if (!grad) return false;
	const hasGradShape =
		person?.isGraduate === true ||
		grad.hasPhoto !== undefined ||
		grad.enrollmentYears !== undefined ||
		grad.graduationYear !== undefined ||
		grad.masters !== undefined ||
		Boolean(item.graduateId) ||
		item.entityType === 'graduate';
	if (!hasGradShape) return false;
	return !grad.hasPhoto || !grad.enrollmentYears?.length;
}

function compareNamesAsc(a: Pick<GraduateContact, 'name' | 'id'>, b: Pick<GraduateContact, 'name' | 'id'>): number {
	return a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' }) || (a.id ?? '').localeCompare(b.id ?? '');
}

function validGraduationYear(item: GraduateContact, deps: Required<ContactLookupDeps>): number | null {
	const year = resolveGradLike(item, deps)?.graduationYear;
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
	const merged: Required<ContactLookupDeps> = { ...DEFAULT_DEPS, ...deps };
	const counts = new Map<string, number>();

	for (const item of items) {
		const grad = resolveGradLike(item, merged);
		if (!grad?.masters) continue;
		for (const id of new Set(graduateMasterIds(grad))) {
			counts.set(id, (counts.get(id) ?? 0) + 1);
		}
	}

	return [...counts]
		.map(([id, count]) => ({ id, name: merged.getMasterName(id) ?? id, count }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' }));
}

function isLinkedContact(item: GraduateContact, deps: Required<ContactLookupDeps>): boolean {
	return Boolean(item.graduateId || (item.entityType && item.entityId) || deps.getPerson(item));
}

function matchesContactFilter(
	item: GraduateContact,
	filter: Pick<ContactViewFilter, 'filterMode' | 'categoryFilter' | 'masterId' | 'queryText'>,
	deps: Required<ContactLookupDeps>
): boolean {
	if (filter.filterMode === 'phone' && item.phones.length === 0) return false;
	if (filter.filterMode === 'telegram' && item.telegrams.length === 0) return false;
	if (filter.filterMode === 'no-form' && !contactNeedsQuestionnaire(item, deps)) return false;
	if (filter.filterMode === 'unlinked' && isLinkedContact(item, deps)) return false;

	const resolved = resolveGradLike(item, deps);
	if (filter.categoryFilter) {
		const cats = deps.getPerson(item)?.categories ?? (item.graduateId ? ['graduate'] : []);
		if (!cats.includes(filter.categoryFilter)) return false;
	}

	if (filter.masterId) {
		if (!resolved?.masters || !graduateMasterIds(resolved).includes(filter.masterId)) return false;
	}

	const q = filter.queryText.trim().toLowerCase();
	if (!q) return true;

	const qTg = q.replace(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\//, '@');
	const qPhone = q.replace(/[^\d+]/g, '');
	const nameEn = deps.getPerson(item)?.nameEn ?? '';
	return (
		item.name.toLowerCase().includes(q) ||
		nameEn.toLowerCase().includes(q) ||
		(item.graduateId ?? '').toLowerCase().includes(q) ||
		(item.entityId ?? '').toLowerCase().includes(q) ||
		item.phones.some((p) => p.toLowerCase().includes(q) || (qPhone.length >= 4 && p.includes(qPhone))) ||
		item.telegrams.some((t) => `@${t}`.toLowerCase().includes(qTg)) ||
		(item.note ?? '').toLowerCase().includes(q)
	);
}

/**
 * Фільтрує контакти (канал, категорія, майстер курсу, пошук) і сортує за обраним режимом.
 * Контакти без року випуску під час сортування за роками завжди ставляться в кінець переліку.
 */
export function filterAndSortContacts(
	items: readonly GraduateContact[],
	filter: ContactViewFilter,
	deps: ContactLookupDeps = {}
): GraduateContact[] {
	const merged: Required<ContactLookupDeps> = { ...DEFAULT_DEPS, ...deps };
	const matched = items.filter((item) => matchesContactFilter(item, filter, merged));

	return matched.sort((a, b) => {
		if (filter.sortMode === 'name-asc') return compareNamesAsc(a, b);
		if (filter.sortMode === 'name-desc') return compareNamesAsc(b, a);

		const yearA = validGraduationYear(a, merged);
		const yearB = validGraduationYear(b, merged);
		if (yearA !== null && yearB !== null) {
			const diff = filter.sortMode === 'year-desc' ? yearB - yearA : yearA - yearB;
			return diff || compareNamesAsc(a, b);
		}
		if (yearA !== null) return -1;
		if (yearB !== null) return 1;
		return compareNamesAsc(a, b);
	});
}
