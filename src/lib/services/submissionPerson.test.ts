import { describe, expect, it } from 'vitest';
import { createPersonFinder } from './submissionPerson';

const find = createPersonFinder([
	{ id: 'kira', slug: 'kiral', code: 'kiral', aliases: ['kira-liubynska'], name: 'Кіра Любинська' },
	{ id: 'olena-1', slug: 'olena-bondar', name: 'Олена Бондар' },
	{ id: 'olena-2', slug: 'olena-bondar-2', name: 'Олена Бондар' }
]);

describe('чия це заявка', () => {
	it('доповнення до наявної сторінки важливіше за ім’я', () => {
		expect(find({ name: 'Хтось Інший', existingGraduateId: 'kira' })?.id).toBe('kira');
	});

	it('знаходить за іменем і за старою адресою-нікнеймом', () => {
		expect(find({ name: 'Кіра Любинська' })?.id).toBe('kira');
		expect(find({ name: 'Кіра', nickname: '/Kira-Liubynska' })?.id).toBe('kira');
	});

	it('однофамільців без нікнейма не вгадує, з нікнеймом — розрізняє', () => {
		expect(find({ name: 'Олена Бондар' })).toBeNull();
		expect(find({ name: 'Олена Бондар', nickname: 'olena-bondar-2' })?.id).toBe('olena-2');
	});

	it('чужий зайнятий нікнейм не дає чужого обличчя', () => {
		expect(find({ name: 'Марко Новий', nickname: 'kiral' })).toBeNull();
	});
});
