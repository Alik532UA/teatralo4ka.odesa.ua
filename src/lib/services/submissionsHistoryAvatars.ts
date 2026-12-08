import { ALL_GRADUATES, GRADUATE_BY_ID } from '#lib/data/graduateLookup';
import { graduatePhoto, type GraduateIndexEntry } from '#lib/data/graduates';
import { getGroupsByMember } from '#lib/data/groups';
import { getMasterById } from '#lib/data/masters';
import type { HistoryItem } from './submissionsHistory';

export interface MasterAvatarInfo {
	id: string;
	name: string;
	photo?: string;
}

export interface MasterSubmissionCount extends MasterAvatarInfo {
	count: number;
}

export function initialsOf(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return '?';
	if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
	return (parts[0][0] + parts[1][0]).toUpperCase();
}

const GRADUATE_BY_SLUG: ReadonlyMap<string, GraduateIndexEntry> = new Map(
	ALL_GRADUATES.map((g) => [g.slug, g])
);

const normName = (s: string) =>
	s.toLowerCase().replace(/['’ʼ`]/g, "'").replace(/\s+/g, ' ').trim();

const GRADUATE_BY_NAME: ReadonlyMap<string, GraduateIndexEntry> = new Map(
	ALL_GRADUATES.map((g) => [normName(g.name), g])
);

function findGraduate(
	row: Pick<HistoryItem, 'graduateId' | 'slug'> & { name?: string }
): GraduateIndexEntry | undefined {
	if (row.graduateId) {
		const byId = GRADUATE_BY_ID.get(row.graduateId) ?? GRADUATE_BY_SLUG.get(row.graduateId);
		if (byId) return byId;
	}
	if (row.slug) {
		const bySlug = GRADUATE_BY_SLUG.get(row.slug) ?? GRADUATE_BY_ID.get(row.slug);
		if (bySlug) return bySlug;
	}
	if (row.name) {
		return GRADUATE_BY_NAME.get(normName(row.name));
	}
	return undefined;
}

export function resolvePersonAvatar(row: Pick<HistoryItem, 'graduateId' | 'slug' | 'name'>): {
	photoUrl?: string;
	initials: string;
} {
	const grad = findGraduate(row);
	return {
		photoUrl: grad?.hasPhoto ? graduatePhoto(grad.slug, 96) : undefined,
		initials: initialsOf(row.name)
	};
}

export function resolveCourseMasters(
	row: Pick<HistoryItem, 'graduateId' | 'slug'> & { name?: string }
): MasterAvatarInfo[] {
	const grad = findGraduate(row);
	if (!grad) return [];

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

	return result;
}

export function summarizeByMaster(rows: readonly HistoryItem[]): MasterSubmissionCount[] {
	const counts = new Map<string, MasterSubmissionCount>();

	for (const row of rows) {
		const masters = resolveCourseMasters(row);
		for (const m of masters) {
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
