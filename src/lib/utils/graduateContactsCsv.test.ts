import { describe, it, expect } from 'vitest';
import { parseCsvMatrix, parseGraduateContactsCsv } from './graduateContactsCsv';

describe('parseGraduateContactsCsv', () => {
	it('розбирає очищений 5-колонковий CSV і зберігає незіставленого окремо', () => {
		const csv = [
			'graduateId,Ім\'я Прізвище,Телефони,Telegram,Нотатка',
			'volodymyr-chalchynskyi,Володимир Чалчинський,+380931112233,,',
			',Тестовий Незнайомець,0970001122,@test_tg,Примітка'
		].join('\n');

		const rows = parseGraduateContactsCsv(csv);
		expect(rows).toHaveLength(2);
		expect(rows[0]).toMatchObject({
			graduateId: 'volodymyr-chalchynskyi',
			matchKind: 'id',
			phones: ['+380931112233']
		});
		expect(rows[1]).toMatchObject({
			graduateId: '',
			matchKind: 'unmatched',
			phones: ['+380970001122'],
			telegrams: ['test_tg'],
			note: 'Примітка'
		});
	});

	it('розбирає сирий Google Forms CSV з переносами в заголовку та обʼєднує дублі', () => {
		const csv = [
			'"👔 Ім\'я Прізвище","умовний slug","📱 Мобільний телефон\nтелеграм"',
			'"Злата Скальская","","095 111 22 33"',
			'"Злата Скальська","","@zlata_tg"',
			'"Порожній Запис","",""'
		].join('\n');

		expect(parseCsvMatrix(csv)).toHaveLength(4);
		const rows = parseGraduateContactsCsv(csv);
		expect(rows).toHaveLength(1);
		expect(rows[0].graduateId).toBe('zlata-skalska');
		expect(rows[0].phones).toEqual(['+380951112233']);
		expect(rows[0].telegrams).toEqual(['zlata_tg']);
	});
});
