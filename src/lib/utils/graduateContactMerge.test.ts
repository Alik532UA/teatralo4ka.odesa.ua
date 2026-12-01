import { describe, it, expect } from 'vitest';
import {
	buildContactDocId,
	mergeContactInputs,
	prepareValidatedContact
} from './graduateContactMerge';

describe('buildContactDocId', () => {
	it('віддає graduateId для привʼязаного профілю й зберігає існуючий unlinked_ ID', () => {
		expect(buildContactDocId({ graduateId: 'alik-zapolnov', name: 'Алік' })).toBe('alik-zapolnov');
		expect(
			buildContactDocId({ existingId: 'unlinked_ivan_1234', name: 'Іван Новий' })
		).toBe('unlinked_ivan_1234');
	});

	it('додає унікальний суфікс для нових незіставлених контактів із однаковим іменем', () => {
		const a = buildContactDocId({ name: 'Іван Іванов' }, () => 'aaa111');
		const b = buildContactDocId({ name: 'Іван Іванов' }, () => 'bbb222');
		expect(a).toMatch(/^unlinked_/);
		expect(b).toMatch(/^unlinked_/);
		expect(a).not.toBe(b);
	});
});

describe('mergeContactInputs & prepareValidatedContact', () => {
	it('обʼєднує телефони, hiddenTelegramPhones, Telegram (без урахування регістру) і примітки', () => {
		const merged = mergeContactInputs(
			{
				phones: ['+380930000001'],
				hiddenTelegramPhones: ['+380930000001'],
				telegrams: ['UserOne'],
				note: 'Дзвонити ввечері'
			},
			{
				graduateId: 'test-grad',
				name: 'Тест',
				phones: ['+380930000001', '+380670000002'],
				telegrams: ['userone', 'UserTwo'],
				note: 'Із заявки',
				source: 'csv'
			}
		);

		expect(merged.phones).toEqual(['+380930000001', '+380670000002']);
		expect(merged.hiddenTelegramPhones).toEqual(['+380930000001']);
		expect(merged.telegrams).toEqual(['UserOne', 'UserTwo']);
		expect(merged.note).toBe('Дзвонити ввечері; Із заявки');
	});

	it('відкидає hiddenTelegramPhones для видаленого номера та чистить @ у хендлах', () => {
		const prepared = prepareValidatedContact('test-grad', {
			graduateId: 'test-grad',
			name: ' Тест ',
			phones: ['+380930000001', '+380930000001'],
			hiddenTelegramPhones: ['+380930000001', '+380999999999'],
			telegrams: ['@Alik532', 'alik532'],
			note: ' Коментар ',
			source: 'manual'
		});

		expect(prepared.phones).toEqual(['+380930000001']);
		expect(prepared.hiddenTelegramPhones).toEqual(['+380930000001']);
		expect(prepared.telegrams).toEqual(['Alik532']);
		expect(prepared.note).toBe('Коментар');
	});
});
