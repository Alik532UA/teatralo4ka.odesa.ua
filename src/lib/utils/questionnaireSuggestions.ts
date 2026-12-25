import { GROUPS } from '#lib/data/groups';
import { MASTERS, masterSection } from '#lib/data/masters';
import { PLAYS } from '#lib/data/plays';
import type {
	SubmissionDepartment,
	SubmissionMasterEntry,
	SubmissionVariant
} from '#lib/schemas/submissions';
import { classmateTeachers, getSelectedGroupObjects, recordedMasters } from '#lib/utils/questionnaireRecords';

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

/** Напрями музичного відділення, що в картках людей записані окремо. */
const MUSIC = ['music', 'vocal', 'guitar', 'piano'];

/**
 * Чи пропонувати людину при таких відділеннях: лише її відділення, тож режисери
 * бувають тільки в театралів. Вписати прізвищем можна кого завгодно.
 */
function fitsDepartments(own: readonly string[] | undefined, chosen: readonly string[]): boolean {
	if (chosen.length === 0) return true;
	return Boolean(own?.some((d) => chosen.includes(d) || (chosen.includes('music') && MUSIC.includes(d))));
}

/** Завідувачка кафедри, яка й далі веде курси, хоч у розділі «Режисери» її немає. */
const HEAD_WHO_LEADS_COURSES = 'svitlana-ryskina';

/**
 * Майстри на вибір — лише обраних відділень. Учневі на театральному — нинішні
 * режисери та Риськіна, на інших — нинішні майстри; випускникові — усі, кого
 * бодай раз записували майстром. Пошук за прізвищем іде серед усіх викладачів.
 */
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
	const recorded = recordedMasters();
	const depts = options.departments ?? [];
	const offered = (m: (typeof MASTERS)[number]) => {
		if (!fitsDepartments(m.departments, depts)) return false;
		if (groupMasterIds.has(m.id)) return true;
		if (options.variant !== 'student') return recorded.has(m.id);
		if (masterSection(m) === 'directors' || m.id === HEAD_WHO_LEADS_COURSES) return true;
		// Решта відділень: театральні тут не проходять, бо для них є список вище.
		const others = depts.filter((d) => d !== 'theatre');
		return others.length > 0 && fitsDepartments(m.departments, others) && m.status === 'active' && recorded.has(m.id);
	};
	const score = (m: (typeof MASTERS)[number]) =>
		(groupMasterIds.has(m.id) ? 100_000 : 0) +
		(m.photo ? 500 : 0) +
		(recorded.get(m.id) ?? 0);
	return MASTERS.filter(offered).sort((a, b) => score(b) - score(a));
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
	const depts = options.departments ?? [];
	const classmates = classmateTeachers(options.selectedGroups ?? []);
	return MASTERS.filter(
		(m) =>
			// Обличчя без фото — це дві літери, за якими нікого не впізнати; їх знайде пошук.
			Boolean(m.photo) &&
			// Без записаного відділення (Олена Ткач — аудіотеатр) людину не відкидаємо.
			(!m.departments?.length || fitsDepartments(m.departments, depts)) &&
			!NON_TEACHING_CATEGORIES.has(m.category ?? '') &&
			(m.category !== 'administration' || (m.subjects?.length ?? 0) > 0)
	)
		.sort((a, b) => {
			const score = (m: (typeof MASTERS)[number]) => {
				let s = 0;
				if (groupTeacherSubjects.has(m.id)) s += 1000;
				const named = classmates.get(m.id) ?? 0;
				if (named > 0) s += 500 + named * 10;
				if (options.variant === 'student' && m.status === 'active') s += 120;
				if (depts.length > 0 && fitsDepartments(m.departments, depts)) s += 50;
				if ((m.subjects?.length ?? 0) > 0) s += 10;
				return s;
			};
			return score(b) - score(a);
		})
		.slice(0, 24)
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
		if (activeYear === null) return p.year <= currentYear;
		if (variant === 'student') return p.year >= activeYear && p.year <= currentYear;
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
