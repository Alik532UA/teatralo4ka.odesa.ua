/**
 * Викладачі з даних сайту (`/residents/adults`) для кнопки «Вибрати з існуючих».
 * За замовчуванням позначені ті, хто веде уроки: не охорона, не клінінг, не
 * бухгалтерія. Директорка й завуч — адміністрація, але з предметами, тож позначені.
 */
import { SUBJECT_CATALOG } from './defaults.ts';
import { cleanName, nameKey, shortNameOf } from './names.ts';

export interface SiteMaster {
	id: string;
	fullName?: string;
	displayName: string;
	status?: string;
	visibility?: string;
	category?: string | string[];
	subjects?: string[];
	roleTitle?: string;
}

export interface StaffCandidate {
	id: string;
	name: string;
	shortName: string;
	subjects: string[];
	role: string;
	/** Має картку на сторінці «Дорослі». */
	listed: boolean;
	checked: boolean;
}

const NOT_TEACHING = new Set(['support', 'production', 'it']);

/** Лише ті написання з сайту, що є предметами: «Режисер» чи «Участь у виставах» — ні. */
function subjectKeys(titles: readonly string[]): string[] {
	const keys = titles.flatMap((title) => {
		const wanted = nameKey(title);
		const found = SUBJECT_CATALOG.find((c) => nameKey(c.title) === wanted || c.aliases?.some((a) => nameKey(a) === wanted));
		return found ? [found.key] : [];
	});
	return [...new Set(keys)];
}

export function staffCandidates(masters: readonly SiteMaster[]): StaffCandidate[] {
	return masters
		.filter((m) => m.status === 'active')
		.map((m) => {
			// Дівоче прізвище в дужках у документах школи не пишуть.
			const name = cleanName((m.fullName || m.displayName).replace(/\([^)]*\)/g, ' '));
			const subjects = subjectKeys(m.subjects ?? []);
			const categories = Array.isArray(m.category) ? m.category : m.category ? [m.category] : [];
			const listed = !m.visibility;
			const teaches = subjects.length > 0 || /виклада/i.test(m.roleTitle ?? '');
			return {
				id: m.id,
				name,
				shortName: shortNameOf(name),
				subjects,
				role: m.roleTitle ?? '',
				listed,
				checked: listed && teaches && !categories.some((c) => NOT_TEACHING.has(c))
			};
		})
		.sort((a, b) => Number(b.listed) - Number(a.listed) || a.name.localeCompare(b.name, 'uk'));
}
