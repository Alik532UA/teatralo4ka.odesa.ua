// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { groupTeacherPreset } from './questionnaireRecords';
import { suggestMasters, suggestTeachers } from './questionnaireSuggestions';
import { defaultTeacherSubject, teacherSubjectOptions, withoutMasterDuplicates } from './teacherSubjects';

describe('предмет викладача в анкеті', () => {
	it('кілька предметів — нічого не підставляється, є вибір без акторської', () => {
		expect(defaultTeacherSubject('tetiana-isachkina', false, 'Акторська майстерність')).toBeUndefined();
		expect(teacherSubjectOptions('tetiana-isachkina', false)).toEqual(['Сценічна мова', 'Індивідуальна сценічна мова']);
		expect(teacherSubjectOptions('svitlana-ryskina', false)).toEqual(['Сценічна мова', 'Індивідуальна сценічна мова']);
		expect(defaultTeacherSubject('vladyslav-mykhailiuk', false)).toBeUndefined();
	});

	it('єдиний можливий предмет підставляється: Примак-викладач — сценрух', () => {
		expect(defaultTeacherSubject('pavlo-prymak', false)).toBe('Сценічний рух');
		expect(defaultTeacherSubject('olha-chervoniak', false)).toBe('Вокал');
	});

	it('майстрові курсу акторську не пропонують', () => {
		expect(defaultTeacherSubject('fedir-tkach', true)).toBeUndefined();
		expect(teacherSubjectOptions('fedir-tkach', true)).toEqual(['Сценічна мова']);
	});

	it('повтор майстра прибирається, інший його предмет лишається', () => {
		const masters = [{ id: 'fedir-tkach', name: 'Ткач Федір Федорович' }];
		const teacher = (subject?: string) => ({ id: 'fedir-tkach', name: 'Ткач Федір Федорович', subject });
		expect(withoutMasterDuplicates([teacher('Акторська майстерність'), teacher()], masters)).toEqual([]);
		expect(withoutMasterDuplicates([teacher('Акторська майстерність, Сценічна мова')], masters)).toEqual([
			teacher('Сценічна мова')
		]);
		expect(withoutMasterDuplicates([teacher('Акторська майстерність')], [])).toHaveLength(1);
	});
});

describe('кого анкета пропонує майстром курсу', () => {
	const ids = (variant: 'graduate' | 'student', departments: ('theatre' | 'art' | 'music')[] = ['theatre']) =>
		suggestMasters('', { variant, departments }).map((m) => m.id);

	it('того, кого ніколи не записували майстром, — лише пошуком за прізвищем', () => {
		for (const id of ['vira-yemtsova-datsiuk', 'nataliia-afanasieva']) {
			expect(ids('student')).not.toContain(id);
			expect(ids('graduate')).not.toContain(id);
		}
		expect(suggestMasters('Афанасьєва').map((m) => m.id)).toContain('nataliia-afanasieva');
	});

	it('учневі — нинішні режисери й Риськіна; випускникові — і колишні майстри', () => {
		expect(ids('student')).toContain('svitlana-ryskina');
		expect(ids('student')).not.toContain('oleh-shevchuk');
		expect(ids('graduate')).toContain('oleh-shevchuk');
		expect(ids('student', ['art'])[0]).toBe('vira-koval');
	});

	it('режисерів пропонують лише театральному відділенню', () => {
		for (const variant of ['student', 'graduate'] as const) {
			for (const departments of [['art'], ['music'], ['art', 'music']] as ('art' | 'music')[][]) {
				const offered = suggestMasters('', { variant, departments });
				expect(offered.length).toBeGreaterThan(0);
				expect(offered.map((m) => m.id)).not.toContain('fedir-tkach');
				const allowed = departments.flatMap((d) => (d === 'music' ? ['music', 'vocal', 'guitar', 'piano'] : [d]));
				expect(offered.every((m) => m.departments?.some((d) => allowed.includes(d)))).toBe(true);
			}
			expect(ids(variant)).toContain('fedir-tkach');
			expect(ids(variant, ['art', 'theatre'])).toEqual(expect.arrayContaining(['fedir-tkach', 'vira-koval']));
		}
		expect(suggestMasters('Ткач Федір', { departments: ['music'] }).map((m) => m.id)).toContain('fedir-tkach');
	});
});

describe('підказки з групи', () => {
	it('викладачі групи заповнюються самі, майстер курсу — ні', () => {
		const masters = [{ id: 'fedir-tkach', name: 'Ткач Федір Федорович' }];
		const preset = groupTeacherPreset(['Хлопаффки'], masters);
		expect(preset.length).toBeGreaterThan(0);
		expect(preset.map((p) => p.id)).not.toContain('fedir-tkach');
	});

	it('коли в групі викладачів не записано, першими йдуть викладачі одногрупників', () => {
		expect(groupTeacherPreset(['RePeTe'], [])).toEqual([]);
		const first = suggestTeachers('', { variant: 'student', departments: ['theatre'], selectedGroups: ['RePeTe'] });
		expect(first.slice(0, 4).map((m) => m.id)).toContain('olha-chervoniak');
	});
});
