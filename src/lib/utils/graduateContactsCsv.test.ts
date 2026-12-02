import { describe, it, expect } from 'vitest';
import {
	parseCsvMatrix,
	parseGraduateContactsCsv,
	serializeGraduateContactsCsv
} from './graduateContactsCsv';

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

describe('serializeGraduateContactsCsv', () => {
	it('формує UTF-8 BOM RFC-4180 CSV із круговим імпортом через parseGraduateContactsCsv', () => {
		const csv = serializeGraduateContactsCsv([
			{
				graduateId: 'volodymyr-chalchynskyi',
				name: 'Володимир Чалчинський',
				phones: ['+380931112233', '+380671112233'],
				telegrams: ['vova_tg'],
				note: 'Примітка, з "лапками"\nі переносом'
			},
			{
				graduateId: '',
				name: 'Невідомий Випускник',
				phones: ['+380970001122'],
				telegrams: ['unknown_tg'],
				note: '=HYPERLINK("https://evil.example")'
			}
		]);

		expect(csv.startsWith('\uFEFFgraduateId,name,phones,telegrams,note\r\n')).toBe(true);
		expect(csv).toContain("'+380931112233");
		expect(csv).toContain("'@vova_tg");
		expect(csv).toContain("'=HYPERLINK");

		const reimported = parseGraduateContactsCsv(csv);
		expect(reimported).toHaveLength(2);
		expect(reimported[0]).toMatchObject({
			graduateId: 'volodymyr-chalchynskyi',
			matchKind: 'id',
			phones: ['+380931112233', '+380671112233'],
			telegrams: ['vova_tg'],
			note: 'Примітка, з "лапками"\nі переносом'
		});
		expect(reimported[1]).toMatchObject({
			graduateId: '',
			phones: ['+380970001122'],
			telegrams: ['unknown_tg'],
			note: '=HYPERLINK("https://evil.example")'
		});
	});

	it('екранує формульні префікси в усіх колонках CSV, включно з id, phones та telegrams', () => {
		const csv = serializeGraduateContactsCsv([
			{
				graduateId: '=evil-id',
				name: '+InjectedName',
				phones: ['=CMD|calc'],
				telegrams: ['@bad_tg'],
				note: '-formula'
			}
		]);
		expect(csv).toContain("'=evil-id,'+InjectedName,'=CMD|calc,'@bad_tg,'-formula");
	});

	it('експортує й імпортує не-випускників із префіксом entityType:entityId', () => {
		const csv = serializeGraduateContactsCsv([
			{
				graduateId: '',
				entityType: 'master',
				entityId: 'fedir-tkach',
				name: 'Федір Ткач',
				phones: ['+380931112233'],
				telegrams: [],
				note: ''
			}
		]);
		expect(csv).toContain('master:fedir-tkach,Федір Ткач');
		const rows = parseGraduateContactsCsv(csv);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			personKey: 'master:fedir-tkach',
			entityType: 'master',
			entityId: 'fedir-tkach',
			graduateId: '',
			matchKind: 'id'
		});
	});
});
