import { describe, it, expect } from 'vitest';
import { GraduateContactSchema } from './graduateContacts';

describe('GraduateContactSchema', () => {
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

	it('підставляє порожній hiddenTelegramPhones для старих документів без цього поля', () => {
		const res = GraduateContactSchema.safeParse({
			name: 'Старий запис',
			phones: ['+380930000000']
		});
		expect(res.success).toBe(true);
		if (res.success) {
			expect(res.data.hiddenTelegramPhones).toEqual([]);
		}
	});

	it('відкидає порожнє імʼя або завелику примітку', () => {
		expect(GraduateContactSchema.safeParse({ name: '' }).success).toBe(false);
		expect(
			GraduateContactSchema.safeParse({
				name: 'Тест',
				note: 'а'.repeat(1001)
			}).success
		).toBe(false);
	});
});
