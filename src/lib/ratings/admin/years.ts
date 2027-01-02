/**
 * Перехід на новий навчальний рік без змін у коді: з груп поточного року складається
 * звичайний файл імпорту для наступного, а пише його вже перевірений `adminImport`.
 */
import { exportFile, type CurrentData } from '../import/template.ts';
import type { ImportFile } from '../import/format.ts';

export interface SemesterDates {
	start: string;
	end: string;
}
export type YearSemesters = Record<'1' | '2', SemesterDates>;

export interface RolloverRow {
	from: string;
	code: string;
	kind: 'E' | 'T';
	include: boolean;
	students: number;
}

export function nextYearId(yearId: string): string {
	const start = Number(yearId.slice(0, 4)) + 1;
	return `${start}-${start + 1}`;
}

/** Та сама дата за рік; 29 лютого стає 28-м. */
export function shiftDate(iso: string): string {
	if (!iso) return '';
	const [year, month, day] = iso.split('-');
	return `${Number(year) + 1}-${month}-${month === '02' && day === '29' ? '28' : day}`;
}

/** Другий семестр — лише коли він уже почався: на канікулах ще добивають перший. */
export function semesterByDate(semesters: Partial<YearSemesters> | undefined, today: string): 1 | 2 {
	const second = semesters?.['2']?.start;
	return second && today >= second ? 2 : 1;
}

/**
 * Наступний клас: 2Е-1 → 3Е-1. У театральному відділенні з другого класу замість
 * «поведінки» — «контрольний захід» (1Т — E, 2Т і далі — T).
 */
export function promoteGroup(code: string, kind: 'E' | 'T'): { code: string; kind: 'E' | 'T' } {
	const match = /^(\d+)(.*)$/.exec(code);
	if (!match) return { code, kind };
	const next = Number(match[1]) + 1;
	return { code: `${next}${match[2]}`, kind: /^Т/.test(match[2] ?? '') && next >= 2 ? 'T' : kind };
}

export function rolloverRows(data: CurrentData): RolloverRow[] {
	return data.groups.map((g) => ({
		from: g.code,
		...promoteGroup(g.code, g.kind === 'E' ? 'E' : 'T'),
		include: true,
		students: data.enrollments.filter((e) => e.groupId === g.id && e.status !== 'left').length
	}));
}

export interface RolloverRequest {
	yearId: string;
	semesters: YearSemesters;
	naThreshold: number;
	rows: readonly RolloverRow[];
}

/**
 * Викладачі й предмети спільні для всіх років, тож у файлі їх немає. Учні отримують
 * нові записи цього року, а оцінки попереднього лишаються там, де були.
 */
export function rolloverFile(data: CurrentData, request: RolloverRequest): ImportFile {
	const source = exportFile(request.yearId, data);
	const kept = new Map(request.rows.filter((r) => r.include).map((r) => [r.from, r]));
	return {
		format: source.format,
		version: source.version,
		yearId: request.yearId,
		year: { semesters: request.semesters, naThreshold: request.naThreshold },
		groups: (source.groups ?? []).flatMap((group) => {
			const row = kept.get(group.code);
			if (!row) return [];
			const students = (group.students ?? [])
				.filter((s) => s.status !== 'left')
				.map((s, index) => ({ no: index + 1, name: s.name }));
			return [{ ...group, code: row.code.trim(), kind: row.kind, students }];
		}),
		assignments: (source.assignments ?? []).flatMap((a) => {
			const row = kept.get(a.group);
			return row ? [{ ...a, group: row.code.trim() }] : [];
		})
	};
}
