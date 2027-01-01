import { describe, expect, it } from 'vitest';
import { ACADEMIC_YEARS } from '#lib/data/academicYears';
import { DEFAULT_SEMESTERS } from '../import/defaults.ts';
import { IMPORT_FORMAT, IMPORT_VERSION, parseImportFile, type ImportFile } from '../import/format.ts';
import { planImport, type ExistingData, type ImportPlan } from '../import/plan.ts';
import { exportFile, templateFile } from '../import/template.ts';

const YEAR = '2026-2027';

const empty = (): ExistingData => ({
	yearExists: false,
	cardsExists: false,
	uiExists: false,
	subjects: [],
	teachers: [],
	groups: [],
	enrollments: [],
	assignments: [],
	cellIds: []
});

const file = (patch: Partial<ImportFile>): ImportFile => ({
	format: IMPORT_FORMAT,
	version: IMPORT_VERSION,
	yearId: YEAR,
	...patch
});

/** База після запису плану — щоб перевіряти повторний імпорт. */
function applied(before: ExistingData, plan: ImportPlan): ExistingData {
	const { ops } = plan;
	return {
		yearExists: true,
		cardsExists: true,
		uiExists: true,
		subjects: [...before.subjects, ...ops.subjects],
		teachers: [
			...before.teachers,
			...ops.teachers.filter((t) => t.create).map((t) => ({ id: t.id, displayName: t.displayName!, shortName: t.shortName, subjects: t.subjects }))
		],
		groups: [
			...before.groups,
			...ops.groups.filter((g) => g.create).map((g) => ({ id: g.id, ...g.data }) as ExistingData['groups'][number])
		],
		enrollments: [
			...before.enrollments,
			...ops.students.filter((s) => s.create).map((s) => ({ studentId: s.studentId, groupId: s.groupId, displayName: s.displayName, no: s.no, status: s.status }))
		],
		assignments: [...before.assignments, ...ops.assignments.map((a) => ({ ...a, status: 'active' }))],
		cellIds: [...before.cellIds, ...ops.cells.map((c) => c.id)]
	};
}

const school = file({
	teachers: [{ id: 'maister', name: 'Майстер Марія Іванівна', subjects: ['Акторська майстерність', 'Режисер'] }],
	groups: [
		{
			code: '2E-1', // латинська E: має стати кириличною
			department: 'E',
			kind: 'E',
			masterTeacherIds: ['maister'],
			subjects: [{ key: 'acting', lessonsPerWeek: 2 }, { key: 'Танець' }],
			students: [{ last: 'Перший', first: 'Учень' }, { name: 'Друга Учениця' }]
		}
	],
	assignments: [{ teacher: 'Майстер Марія Іванівна', group: '2Е-1', subject: 'acting' }]
});

describe('імпорт складу школи', () => {
	it('порожня база: створює рік, довідник предметів і весь склад із клітинками', () => {
		const plan = planImport(school, empty());
		expect(plan.errors).toEqual([]);
		expect(plan.ops.year).toMatchObject({ id: YEAR, status: 'active' });
		expect(plan.ops.subjects.map((s) => s.key)).toContain('fairyTale');
		expect(plan.ops.groups[0].id).toBe(`${YEAR}_2Е-1`);
		expect(plan.ops.students.map((s) => s.no)).toEqual([1, 2]);
		expect(plan.ops.cells).toHaveLength(4);
		expect(plan.ops.assignments).toEqual([{ teacherId: 'maister', groupId: `${YEAR}_2Е-1`, subjectKey: 'acting', create: true }]);
		expect(plan.ops.teachers[0].subjects).toEqual(['acting']);
		expect(plan.warnings.join()).toContain('Режисер');
	});

	it('той самий файл удруге нічого не змінює', () => {
		const first = planImport(school, empty());
		const second = planImport(school, applied(empty(), first));
		expect(second.errors).toEqual([]);
		for (const key of ['teachers', 'groups', 'students', 'assignments', 'subjects'] as const) {
			expect({ key, ...second.summary[key], same: 0 }).toEqual({ key, create: 0, update: 0, same: 0 });
		}
		expect(second.summary.cells).toBe(0);
		expect(second.ops.year).toBeNull();
	});

	it('вивантажені дані імпортуються назад без змін', () => {
		const state = applied(empty(), planImport(school, empty()));
		const exported = exportFile(YEAR, state);
		expect(parseImportFile(exported).errors).toEqual([]);
		const plan = planImport(exported, state);
		expect(plan.errors).toEqual([]);
		expect(plan.ops.students).toEqual([]);
		expect(plan.ops.teachers).toEqual([]);
		expect(plan.ops.groups).toEqual([]);
		expect(plan.ops.assignments).toEqual([]);
	});

	it('доповнює наявну групу: лише новий учень і нові клітинки, нічого не видаляє', () => {
		const state = applied(empty(), planImport(school, empty()));
		const plan = planImport(file({ groups: [{ code: '2Е-1', students: [{ name: 'Третій Учень' }] }] }), state);
		expect(plan.errors).toEqual([]);
		expect(plan.ops.students).toMatchObject([{ no: 3, create: true }]);
		expect(plan.ops.cells).toHaveLength(2);
		expect(plan.ops.studentCounts[`${YEAR}_2Е-1`]).toBe(3);
	});

	it('помилки: зайнятий номер, схоже ім’я без id, невідомий предмет і чужа група', () => {
		const state = applied(empty(), planImport(school, empty()));
		const plan = planImport(
			file({
				teachers: [{ name: 'Майстер Марія Петрівна' }],
				groups: [{ code: '2Е-1', subjects: [{ key: 'Алхімія' }], students: [{ name: 'Інший Учень', no: 1 }] }],
				assignments: [{ teacher: 'maister', group: '9Z-9', subject: 'acting' }]
			}),
			state
		);
		const all = plan.errors.join('\n');
		expect(all).toContain('схоже на «Майстер Марія Іванівна»');
		expect(all).toContain('Алхімія');
		expect(all).toContain('№1 мають двоє');
		expect(all).toContain('9Z-9');
	});

	it('відбиток плану змінюється разом зі змістом', () => {
		const a = planImport(school, empty()).hash;
		expect(planImport(school, empty()).hash).toBe(a);
		expect(planImport(file({ teachers: [{ name: 'Інша Людина' }] }), empty()).hash).not.toBe(a);
	});

	it('файл із помилкою в полі називає місце', () => {
		const errors = parseImportFile({ ...school, groups: [{ code: '1', students: [{ lastname: 'X' }] }] }).errors;
		expect(errors.join()).toContain('groups[0].students[0]: невідоме поле: lastname');
	});

	it('шаблон проходить власну перевірку', () => {
		expect(parseImportFile(templateFile(YEAR)).errors).toEqual([]);
		expect(planImport(templateFile(YEAR), empty()).errors).toEqual([]);
	});

	it('дати семестрів збігаються з календарем школи', () => {
		const calendar = ACADEMIC_YEARS[YEAR].semesters;
		expect(DEFAULT_SEMESTERS[YEAR]['1']).toEqual(calendar[0]);
		expect(DEFAULT_SEMESTERS[YEAR]['2']).toEqual(calendar[1]);
	});
});
