import { describe, expect, it } from 'vitest';
import {
	ALL_PEOPLE,
	getPersonByKey,
	matchesPersonQuery,
	parsePersonKey,
	resolvePersonByRef
} from './personLookup';

describe('personLookup', () => {
	it('обʼєднує всі 4 реєстри без дублів подвійних ролей', () => {
		const cats = new Set(ALL_PEOPLE.flatMap((p) => p.categories));
		expect(cats.has('graduate')).toBe(true);
		expect(cats.has('student')).toBe(true);
		expect(cats.has('master')).toBe(true);
		expect(cats.has('expert')).toBe(true);
		expect(cats.has('friend')).toBe(true);

		const osadchaMatches = ALL_PEOPLE.filter(
			(p) => p.graduateId === 'yevheniia-burian' || p.masterId === 'yevheniia-osadcha'
		);
		expect(osadchaMatches).toHaveLength(1);
		expect(osadchaMatches[0].key).toBe('yevheniia-burian');
		expect(osadchaMatches[0].categories).toContain('graduate');
		expect(osadchaMatches[0].categories).toContain('master');

		const beniukMatches = ALL_PEOPLE.filter(
			(p) => p.expertSlug === 'bohdan-beniuk' || p.friendSlug === 'bohdan-beniuk'
		);
		expect(beniukMatches).toHaveLength(1);
		expect(beniukMatches[0].key).toBe('expert:bohdan-beniuk');
		expect(beniukMatches[0].categories).toEqual(['expert', 'friend']);
	});

	it('включає рівні direct та учнів у пошук', () => {
		const direct = getPersonByKey('volodymyr-zakharchenko');
		expect(direct).toBeDefined();
		expect(direct?.visibility).toBe('direct');

		const students = ALL_PEOPLE.filter((p) => p.graduateKind === 'student');
		expect(students.length).toBeGreaterThan(0);
		expect(students[0].categories).toContain('student');
	});

	it('розпізнає канонічні ключі та зворотно сумісно розвʼязує посилання', () => {
		expect(parsePersonKey('master:fedir-tkach')).toEqual({
			entityType: 'master',
			entityId: 'fedir-tkach'
		});
		expect(parsePersonKey('volodymyr-chalchynskyi')).toEqual({
			entityType: 'graduate',
			entityId: 'volodymyr-chalchynskyi'
		});

		expect(resolvePersonByRef({ graduateId: 'volodymyr-chalchynskyi' })?.key).toBe(
			'volodymyr-chalchynskyi'
		);
		expect(
			resolvePersonByRef({ entityType: 'master', entityId: 'yevheniia-osadcha' })?.key
		).toBe('yevheniia-burian');
		expect(
			resolvePersonByRef({ entityType: 'expert', entityId: 'bohdan-strutynskyi' })?.entityType
		).toBe('expert');
	});

	it('шукає з урахуванням апострофів, англійських імен та міста', () => {
		const burian = getPersonByKey('yevheniia-burian');
		expect(burian).toBeDefined();
		expect(matchesPersonQuery(burian!, "бур'ян")).toBe(true);
		expect(matchesPersonQuery(burian!, 'бурʼян')).toBe(true);

		const strutynskyi = getPersonByKey('expert:bohdan-strutynskyi');
		expect(strutynskyi).toBeDefined();
		expect(matchesPersonQuery(strutynskyi!, 'Bohdan Київ')).toBe(true);
	});
});
