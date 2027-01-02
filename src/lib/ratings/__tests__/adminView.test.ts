import { describe, expect, it } from 'vitest';
import { changeView, readView, viewQuery } from '../admin/adminView.ts';
import { filterTeachers, inviteMessage, teacherState } from '../admin/teacherList.ts';
import { nextYearId, promoteGroup, rolloverFile, rolloverRows, semesterByDate, shiftDate } from '../admin/years.ts';
import { parseImportFile } from '../import/format.ts';
import { planImport, type ExistingData } from '../import/plan.ts';

describe('адреса адмінки', () => {
	it('читає вкладку, рік, семестр і вибір та складає їх назад', () => {
		const view = readView('?tab=groups&year=2027-2028&sem=2&group=3%D0%95-1');
		expect(view).toEqual({ tab: 'groups', year: '2027-2028', sem: 2, group: '3Е-1', view: null });
		expect(readView(viewQuery(view))).toEqual(view);
	});

	it('сміття в адресі не ламає сторінку', () => {
		expect(readView('?tab=nope&year=abc&sem=7')).toMatchObject({ tab: 'overview', year: null, sem: null });
		expect(viewQuery(readView(''))).toBe('');
	});

	it('інша вкладка забуває вибір попередньої, але не рік', () => {
		const next = changeView(readView('?tab=teachers&year=2026-2027&view=nopin'), { tab: 'groups' });
		expect(next).toMatchObject({ tab: 'groups', view: null, year: '2026-2027' });
	});
});

describe('список викладачів', () => {
	const list = [
		{ displayName: 'Мартинʼєва Ганна', active: true, hasPin: false },
		{ displayName: 'Тест Друга', active: true, hasPin: true },
		{ displayName: 'Тест Третій', active: false, hasPin: true }
	];

	it('без PIN — не «може входити», відключений — окремо', () => {
		expect(list.map(teacherState)).toEqual(['nopin', 'ready', 'off']);
		expect(filterTeachers(list, 'nopin', '')).toHaveLength(1);
	});

	it('пошук не спотикається об апостроф', () => {
		expect(filterTeachers(list, 'all', "мартин'єва")).toHaveLength(1);
	});

	it('повідомлення містить PIN і адресу входу', () => {
		const text = inviteMessage('Тест', '123456', 'https://example.test/x');
		expect(text).toContain('123456');
		expect(text).toContain('https://example.test/x');
	});
});

describe('новий навчальний рік', () => {
	const data = {
		subjects: [{ key: 'acting', title: 'Акторська майстерність', kind: 'group' }],
		teachers: [{ id: 't1', displayName: 'Тест Викладач', subjects: ['acting'] }],
		groups: [
			{ id: '2026-2027_1Т-2', code: '1Т-2', department: 'T', kind: 'E', masterTeacherIds: ['t1'], subjects: [{ key: 'acting', lessonsPerWeek: 2 as const, order: 10 }], slots: { indSpeech: true, elective: false } },
			{ id: '2026-2027_7Т-1', code: '7Т-1', department: 'T', kind: 'T', masterTeacherIds: [], subjects: [], slots: { indSpeech: false, elective: false } }
		],
		enrollments: [
			{ studentId: 's1', groupId: '2026-2027_1Т-2', no: 1, displayName: 'Тестовий Перший', status: 'left' },
			{ studentId: 's2', groupId: '2026-2027_1Т-2', no: 2, displayName: 'Тестовий Другий', status: 'active' }
		],
		assignments: [{ teacherId: 't1', groupId: '2026-2027_1Т-2', subjectKey: 'acting', status: 'active' }]
	};

	it('рік, дати й назви груп переходять на крок уперед', () => {
		expect(nextYearId('2026-2027')).toBe('2027-2028');
		expect(shiftDate('2028-02-29')).toBe('2029-02-28');
		expect(promoteGroup('2Е-1', 'E')).toEqual({ code: '3Е-1', kind: 'E' });
		expect(promoteGroup('1Т-2', 'E')).toEqual({ code: '2Т-2', kind: 'T' });
		expect(promoteGroup('Ансамбль', 'T')).toEqual({ code: 'Ансамбль', kind: 'T' });
	});

	it('другий семестр починається зі своєї дати, канікули — ще перший', () => {
		const semesters = { '1': { start: '2026-09-01', end: '2026-12-24' }, '2': { start: '2027-01-11', end: '2027-05-30' } };
		expect(semesterByDate(semesters, '2027-01-02')).toBe(1);
		expect(semesterByDate(semesters, '2027-01-11')).toBe(2);
	});

	it('файл переходу проходить перевірку імпорту: без випускних і без тих, хто вибув', () => {
		const rows = rolloverRows(data).map((r) => ({ ...r, include: r.from !== '7Т-1' }));
		const file = rolloverFile(data, {
			yearId: '2027-2028',
			semesters: { '1': { start: '2027-09-01', end: '2027-12-24' }, '2': { start: '2028-01-11', end: '2028-05-30' } },
			naThreshold: 4,
			rows
		});
		expect(parseImportFile(file).errors).toEqual([]);
		const existing: ExistingData = {
			yearExists: false,
			cardsExists: true,
			uiExists: true,
			subjects: data.subjects,
			teachers: data.teachers,
			groups: [],
			enrollments: [],
			assignments: [],
			cellIds: []
		};
		const plan = planImport(parseImportFile(file).data!, existing);
		expect(plan.errors).toEqual([]);
		expect(plan.summary.groups.create).toBe(1);
		expect(plan.summary.students.create).toBe(1);
		expect(plan.summary.assignments.create).toBe(1);
		expect(plan.ops.groups[0]?.data.kind).toBe('T');
	});
});
