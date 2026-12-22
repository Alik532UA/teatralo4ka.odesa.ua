import { GROUPS } from '#lib/data/groups';
import { MASTERS } from '#lib/data/masters';
import { PLAYS } from '#lib/data/plays';
import type {
	SubmissionDepartment,
	SubmissionMasterEntry,
	SubmissionVariant
} from '#lib/schemas/submissions';

const NON_TEACHING_CATEGORIES = new Set(['it', 'support']);

const CYR_TO_LAT: Record<string, string> = {
	а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ye',
	ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'yi', й: 'y', к: 'k', л: 'l',
	м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u',
	ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '',
	ю: 'yu', я: 'ya', ё: 'yo', э: 'e', ы: 'y', ъ: ''
};

export function suggestNickname(name: string): string {
	const clean = name.trim().toLowerCase();
	if (!clean) return 'margarita';
	let out = '';
	for (const ch of clean) {
		if (ch in CYR_TO_LAT) out += CYR_TO_LAT[ch];
		else if (/[a-z0-9]/.test(ch)) out += ch;
		else if (ch === ' ' || ch === '-' || ch === '_') out += '-';
	}
	const slug = out.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
	return slug.length >= 2 ? slug : 'margarita';
}

export function suggestGroups(
	query: string,
	year: number | null,
	variant: SubmissionVariant = 'graduate'
) {
	const q = query.trim().toLowerCase();
	if (q) {
		return GROUPS.filter((g) =>
			`${g.name} ${g.abbr ?? ''} ${g.slug}`.toLowerCase().includes(q)
		).slice(0, 10);
	}
	if (variant === 'student') {
		const currentYear = new Date().getFullYear();
		return [...GROUPS]
			.sort((a, b) => {
				const aScore = (a.isCurrent ? 100 : 0) + (a.graduationYears.some((y) => y >= currentYear) ? 10 : 0);
				const bScore = (b.isCurrent ? 100 : 0) + (b.graduationYears.some((y) => y >= currentYear) ? 10 : 0);
				return bScore - aScore;
			})
			.slice(0, 10);
	}
	if (year !== null) {
		const exact = GROUPS.filter((g) => g.graduationYears.includes(year));
		if (exact.length > 0) return exact.slice(0, 10);
		const dist = (years: number[]) =>
			years.length ? Math.min(...years.map((y) => Math.abs(y - year))) : 999;
		return [...GROUPS].sort((a, b) => dist(a.graduationYears) - dist(b.graduationYears)).slice(0, 10);
	}
	return GROUPS.slice(0, 10);
}

function getSelectedGroupObjects(selectedGroups: string[]) {
	if (!selectedGroups.length) return [];
	const wanted = new Set(selectedGroups.map((g) => g.trim().toLowerCase()));
	return GROUPS.filter((g) => wanted.has(g.name.toLowerCase()));
}

export function suggestMasters(
	query: string,
	options: {
		variant?: SubmissionVariant;
		departments?: SubmissionDepartment[];
		selectedGroups?: string[];
	} = {}
) {
	const q = query.trim().toLowerCase();
	if (q) {
		return MASTERS.filter((m) =>
			`${m.fullName} ${m.displayName}`.toLowerCase().includes(q)
		).slice(0, 12);
	}
	const groupMasterIds = new Set(
		getSelectedGroupObjects(options.selectedGroups ?? []).flatMap((g) => g.masters.map((m) => m.id))
	);
	const depts = new Set(options.departments ?? []);
	return [...MASTERS]
		.sort((a, b) => {
			const score = (m: (typeof MASTERS)[number]) => {
				let s = 0;
				if (groupMasterIds.has(m.id)) s += 1000;
				if (options.variant === 'student' && m.status === 'active') s += 120;
				if (m.departments?.some((d) => depts.has(d as SubmissionDepartment))) s += 40;
				if (m.category === 'directors' || m.category === 'heads') s += 20;
				if (NON_TEACHING_CATEGORIES.has(m.category ?? '')) s -= 50;
				return s;
			};
			return score(b) - score(a);
		})
		.slice(0, 12);
}

export function suggestTeachers(
	query: string,
	options: {
		variant?: SubmissionVariant;
		departments?: SubmissionDepartment[];
		selectedGroups?: string[];
	} = {}
) {
	const groupTeacherSubjects = new Map<string, string>();
	for (const g of getSelectedGroupObjects(options.selectedGroups ?? [])) {
		for (const t of g.teachers ?? []) {
			if (t.subject && !groupTeacherSubjects.has(t.id)) groupTeacherSubjects.set(t.id, t.subject);
		}
	}
	const q = query.trim().toLowerCase();
	if (q) {
		return MASTERS.filter((m) =>
			`${m.fullName} ${m.displayName}`.toLowerCase().includes(q)
		)
			.slice(0, 12)
			.map((m) => ({ ...m, groupSubject: groupTeacherSubjects.get(m.id) }));
	}
	const depts = new Set(options.departments ?? []);
	return MASTERS.filter(
		(m) =>
			!NON_TEACHING_CATEGORIES.has(m.category ?? '') &&
			(m.category !== 'administration' || (m.subjects?.length ?? 0) > 0)
	)
		.sort((a, b) => {
			const score = (m: (typeof MASTERS)[number]) => {
				let s = 0;
				if (groupTeacherSubjects.has(m.id)) s += 1000;
				if (options.variant === 'student' && m.status === 'active') s += 120;
				if (m.departments?.some((d) => depts.has(d as SubmissionDepartment))) s += 50;
				if ((m.subjects?.length ?? 0) > 0) s += 10;
				return s;
			};
			return score(b) - score(a);
		})
		.slice(0, 12)
		.map((m) => ({
			...m,
			groupSubject: groupTeacherSubjects.get(m.id)
		}));
}

export interface SuggestPlaysOptions {
	query: string;
	filterYear?: number | null;
	activeYear: number | null;
	variant?: SubmissionVariant;
	selectedGroups?: string[];
	selectedMasters?: SubmissionMasterEntry[];
}

export function suggestPlays(
	queryOrOpts: string | SuggestPlaysOptions,
	legacyYear: number | null = null
) {
	const opts: SuggestPlaysOptions =
		typeof queryOrOpts === 'string'
			? { query: queryOrOpts, activeYear: legacyYear }
			: queryOrOpts;

	const q = opts.query.trim().toLowerCase();
	const filterYear = opts.filterYear ?? null;
	const activeYear = opts.activeYear;
	const variant = opts.variant ?? 'graduate';
	const currentYear = new Date().getFullYear();

	const groupObjects = getSelectedGroupObjects(opts.selectedGroups ?? []);
	const groupPlayIds = new Set(
		groupObjects.flatMap((g) => [...g.playIds, ...(g.parts?.flatMap((p) => p.playIds) ?? [])])
	);
	const masterIds = new Set(
		(opts.selectedMasters ?? []).map((m) => m.id).filter((id): id is string => Boolean(id))
	);

	const matchesFilterYear = (playYear: number) => {
		if (filterYear === null) return true;
		if (filterYear >= 1000) return playYear === filterYear;
		if (filterYear >= 10) return String(playYear).startsWith(String(filterYear));
		return true;
	};

	const matchesQuery = (p: (typeof PLAYS)[number]) =>
		!q ||
		p.title.toLowerCase().includes(q) ||
		String(p.year).includes(q) ||
		(p.author?.toLowerCase().includes(q) ?? false) ||
		(p.theatreGroup?.toLowerCase().includes(q) ?? false);

	return PLAYS.filter((p) => {
		if (!matchesFilterYear(p.year) || !matchesQuery(p)) return false;
		if (filterYear !== null || q) return true;
		// Новорічний показ названо роком, що НАСТАЄ (докблок `PlayKind`), тож у грудні
		// він на рік попереду календаря — без запасу його не було б серед підказок.
		const lastYear = p.kind === 'new-year' ? currentYear + 1 : currentYear;
		if (activeYear === null) return p.year <= lastYear;
		if (variant === 'student') return p.year >= activeYear && p.year <= lastYear;
		return p.year <= activeYear;
	})
		.sort((a, b) => {
			if (b.year !== a.year) return b.year - a.year;
			const aMatch =
				(groupPlayIds.has(a.id) ? 2 : 0) +
				(a.masters?.some((id) => masterIds.has(id)) ? 1 : 0);
			const bMatch =
				(groupPlayIds.has(b.id) ? 2 : 0) +
				(b.masters?.some((id) => masterIds.has(id)) ? 1 : 0);
			return bMatch - aMatch;
		})
		.slice(0, 12);
}
