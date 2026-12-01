import { describe, it, expect } from 'vitest';
import { GraduateContactSchema, normalizeGraduateContact } from './graduateContacts';

describe('GraduateContactSchema & normalizeGraduateContact', () => {
	it('приймає коректний запис контакту', () => {
		const res = GraduateContactSchema.safeParse({
			graduateId: 'volodymyr-chalchynskyi',
			name: 'Володимир Чалчинський',
			phones: ['+380930000000', '+380670000001'],
			hiddenTelegramPhones: ['+380670000001'],
			telegrams: ['vchalch'],
			note: 'Дзвонити ввечері',
			source: 'csv'
		});
		expect(res.success).toBe(true);
		if (res.success) {
			expect(res.data.phones).toEqual(['+380930000000', '+380670000001']);
			expect(res.data.hiddenTelegramPhones).toEqual(['+380670000001']);
			expect(res.data.telegrams).toEqual(['vchalch']);
		}
	});

	it('схема не підставляє типові масиви сама, а normalizeGraduateContact заповнює порожні', () => {
		const raw = {
			name: 'Старий запис',
			phones: ['+380930000000']
		};
		const parsed = GraduateContactSchema.safeParse(raw);
		expect(parsed.success).toBe(true);
		if (parsed.success) {
			expect(parsed.data.hiddenTelegramPhones).toBeUndefined();
			expect(parsed.data.telegrams).toBeUndefined();
		}

		const normalized = normalizeGraduateContact(raw);
		expect(normalized).not.toBeNull();
		expect(normalized?.phones).toEqual(['+380930000000']);
		expect(normalized?.hiddenTelegramPhones).toEqual([]);
		expect(normalized?.telegrams).toEqual([]);
	});

	it('відкидає порожнє імʼя або завелику примітку', () => {
		expect(GraduateContactSchema.safeParse({ name: '' }).success).toBe(false);
		expect(normalizeGraduateContact({ name: '' })).toBeNull();
		expect(
			GraduateContactSchema.safeParse({
				name: 'Тест',
				note: 'а'.repeat(1001)
			}).success
		).toBe(false);
	});
});
