import { ALL_GRADUATES } from '#lib/data/graduateLookup';
import { graduatePhoto, type GraduateIndexEntry } from '#lib/data/graduates';
import { getGroupsByMember } from '#lib/data/groups';
import { getMasterById } from '#lib/data/masters';
import type { HistoryItem } from './submissionsHistory';

export interface MasterAvatarInfo {
	id: string;
	name: string;
	photo?: string;
}

export interface EnrichedHistoryRow {
	row: HistoryItem;
	photoUrl?: string;
	initials: string;
	masters: MasterAvatarInfo[];
}

export interface MasterSubmissionCount extends MasterAvatarInfo {
	count: number;
}

const normName = (s: string) =>
	s.toLowerCase().replace(/['’ʼ`]/g, "'").replace(/\s+/g, ' ').trim();

const GRADUATE_BY_KEY = new Map<string, GraduateIndexEntry>();
const GRADUATE_BY_NAME = new Map<string, GraduateIndexEntry>();

for (const grad of ALL_GRADUATES) {
	GRADUATE_BY_KEY.set(grad.id.toLowerCase(), grad);
	GRADUATE_BY_KEY.set(grad.slug.toLowerCase(), grad);
	if (grad.code) GRADUATE_BY_KEY.set(grad.code.toLowerCase(), grad);
	GRADUATE_BY_NAME.set(normName(grad.name), grad);
}

export function initialsOf(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return '?';
	if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
	return (parts[0][0] + parts[1][0]).toUpperCase();
}

function findGraduate(
	row: Pick<HistoryItem, 'graduateId' | 'slug'> & { name?: string }
): GraduateIndexEntry | undefined {
	if (row.graduateId) {
		const byId = GRADUATE_BY_KEY.get(row.graduateId.toLowerCase());
		if (byId) return byId;
	}
	if (row.slug) {
		const bySlug = GRADUATE_BY_KEY.get(row.slug.toLowerCase());
		if (bySlug) return bySlug;
	}
	if (row.name) {
		return GRADUATE_BY_NAME.get(normName(row.name));
	}
	return undefined;
}

export function resolvePersonAvatar(
	row: Pick<HistoryItem, 'graduateId' | 'slug' | 'name' | 'photoUrl'>
): {
	photoUrl?: string;
	initials: string;
} {
	const grad = findGraduate(row);
	return {
		photoUrl: grad?.hasPhoto ? graduatePhoto(grad.slug, 96) : row.photoUrl || undefined,
		initials: initialsOf(row.name)
	};
}

function mastersFromGraduate(
	row: Pick<HistoryItem, 'graduateId' | 'slug' | 'masterIds'> & { name?: string },
	grad: GraduateIndexEntry | undefined
): MasterAvatarInfo[] {
	const seen = new Set<string>();
	const result: MasterAvatarInfo[] = [];

	const addMasterId = (id: string | undefined, fallbackName?: string) => {
		if (!id || seen.has(id)) return;
		seen.add(id);
		const master = getMasterById(id);
		result.push({
			id,
			name: master?.displayName ?? master?.fullName ?? fallbackName ?? id,
			photo: master?.photo
		});
	};

	if (grad) {
		for (const entry of grad.masters ?? []) {
			if (typeof entry === 'string') {
				addMasterId(entry);
			} else if (entry.id) {
				addMasterId(entry.id, entry.name);
			}
		}
		for (const group of getGroupsByMember(grad.id)) {
			for (const gm of group.masters) {
				addMasterId(gm.id, gm.name);
			}
		}
	}

	if (result.length === 0 && row.masterIds?.length) {
		for (const id of row.masterIds) addMasterId(id);
	}

	return result;
}

export function resolveCourseMasters(
	row: Pick<HistoryItem, 'graduateId' | 'slug' | 'masterIds'> & { name?: string }
): MasterAvatarInfo[] {
	return mastersFromGraduate(row, findGraduate(row));
}

export function enrichHistoryRows(rows: readonly HistoryItem[]): EnrichedHistoryRow[] {
	return rows.map((row) => {
		const grad = findGraduate(row);
		return {
			row,
			photoUrl: grad?.hasPhoto ? graduatePhoto(grad.slug, 96) : row.photoUrl || undefined,
			initials: initialsOf(row.name),
			masters: mastersFromGraduate(row, grad)
		};
	});
}

export function summarizeByMaster(rows: readonly HistoryItem[]): MasterSubmissionCount[] {
	return summarizeEnrichedMasters(enrichHistoryRows(rows));
}

export function summarizeEnrichedMasters(
	enriched: readonly EnrichedHistoryRow[]
): MasterSubmissionCount[] {
	const counts = new Map<string, MasterSubmissionCount>();

	for (const item of enriched) {
		for (const m of item.masters) {
			const existing = counts.get(m.id);
			if (existing) {
				existing.count += 1;
			} else {
				counts.set(m.id, { ...m, count: 1 });
			}
		}
	}

	return [...counts.values()].sort(
		(a, b) => b.count - a.count || a.name.localeCompare(b.name, 'uk')
	);
}
