import { describe, expect, it } from 'vitest';
import masters from '#lib/data/masters.index.json';
import { staffCandidates } from '../import/siteStaff.ts';

describe('викладачі із сайту для «Вибрати з існуючих»', () => {
	const list = staffCandidates(masters);
	const one = (id: string) => list.find((c) => c.id === id);

	it('директорка й завуч позначені: у них є уроки', () => {
		expect(one('olena-tkach')?.checked).toBe(true);
		expect(one('oksana-panchenko')).toMatchObject({ checked: true, subjects: ['piano'] });
	});

	it('охорона, клінінг, бібліотекарка, бухгалтерія не позначені', () => {
		for (const id of ['viktor-kurov', 'artur-lytvynenko', 'natalia-stoianova', 'tetiana-korenchuk', 'sofiia-tkach', 'yurii-drankov']) {
			expect(one(id)?.checked, id).toBe(false);
		}
	});

	it('колишніх і почесних у списку немає, дівочих прізвищ у дужках теж', () => {
		const active = new Set(masters.filter((m) => m.status === 'active').map((m) => m.id));
		expect(list.every((c) => active.has(c.id))).toBe(true);
		expect(list.every((c) => !c.name.includes('('))).toBe(true);
	});
});
