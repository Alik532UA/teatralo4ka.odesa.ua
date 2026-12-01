import graduatesIndex from './graduates.index.json';
import type { GraduateIndexEntry } from './graduates';

/**
 * Спільний пошуковий індекс за всім реєстром випускників (`WITH_PAGE`),
 * побудований один раз на рівні модуля, щоб кожен адмінський компонент і
 * парсер не будували власну `Map` і не сортували 600+ записів на кожен рендер.
 */
export const ALL_GRADUATES: readonly GraduateIndexEntry[] =
	graduatesIndex as GraduateIndexEntry[];

export const GRADUATE_BY_ID: ReadonlyMap<string, GraduateIndexEntry> = new Map(
	ALL_GRADUATES.map((g) => [g.id, g])
);

let sortedUkCache: readonly GraduateIndexEntry[] | null = null;

export function getGraduateById(id: string | null | undefined): GraduateIndexEntry | undefined {
	if (!id) return undefined;
	return GRADUATE_BY_ID.get(id);
}

export function getGraduatesSortedUk(): readonly GraduateIndexEntry[] {
	if (!sortedUkCache) {
		sortedUkCache = [...ALL_GRADUATES].sort((a, b) => a.name.localeCompare(b.name, 'uk'));
	}
	return sortedUkCache;
}
