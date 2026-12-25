// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { withGraduateContactDefaults } from '#lib/schemas/graduateContacts';
import { matchContact } from './contactMatch';

const base = [
	withGraduateContactDefaults({
		id: 'khrystyna',
		graduateId: 'khrystyna',
		name: 'Христина Садоєва',
		telegrams: ['SatinSadoieva']
	})
];
const query = { phones: [], telegrams: ['@satinsadoieva'], name: 'Христина Садоєва', personId: 'khrystyna' };

describe('контакт із заявки проти бази', () => {
	it('той самий Telegram іншим регістром і з @ — уже в базі', () => {
		expect(matchContact(base, query).state).toBe('saved');
	});

	it('новий номер у тієї самої людини — доповнити', () => {
		expect(matchContact(base, { ...query, phones: ['067 123 45 67'] }).state).toBe('partial');
	});

	it('канал записаний на іншу людину — кнопка лишається', () => {
		const match = matchContact(base, { ...query, name: 'Ксенія Садоєва', personId: 'kseniia' });
		expect(match).toMatchObject({ state: 'other', contact: { name: 'Христина Садоєва' } });
	});

	it('нікого схожого — новий', () => {
		expect(matchContact(base, { ...query, telegrams: ['inshyi'], name: 'Хтось', personId: undefined })).toEqual({
			state: 'new'
		});
	});
});
