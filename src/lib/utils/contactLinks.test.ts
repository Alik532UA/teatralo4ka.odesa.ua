import { describe, it, expect } from 'vitest';
import {
	formatPhoneDisplay,
	normalizePhoneNumber,
	normalizeTelegramHandle,
	parseContactText,
	phoneTelegramHref,
	phoneTelHref,
	telegramHandleHref
} from './contactLinks';

describe('normalizePhoneNumber', () => {
	it('додає +380 для українських номерів без міжнародного коду', () => {
		expect(normalizePhoneNumber('063 123 45 67')).toBe('+380631234567');
		expect(normalizePhoneNumber('380631234567')).toBe('+380631234567');
		expect(normalizePhoneNumber('0380631234567')).toBe('+380631234567');
		expect(normalizePhoneNumber('931234567')).toBe('+380931234567');
	});

	it('зберігає наявні міжнародні коди', () => {
		expect(normalizePhoneNumber('+420776419339')).toBe('+420776419339');
		expect(normalizePhoneNumber('+37369123456')).toBe('+37369123456');
		expect(normalizePhoneNumber('+14381234567')).toBe('+14381234567');
	});
});

describe('parseContactText', () => {
	it('розділяє кілька телефонів, Telegram і примітки', () => {
		const res = parseContactText('098 111 22 33 (@Test_User тг)');
		expect(res.phones).toEqual(['+380981112233']);
		expect(res.telegrams).toEqual(['Test_User']);
		expect(res.note).toBe('');
	});

	it('розуміє голі латинські ніки та посилання t.me', () => {
		expect(parseContactText('https://t.me/karriiiiiiii').telegrams).toEqual(['karriiiiiiii']);
		expect(parseContactText('givankey - телеграм').telegrams).toEqual(['givankey']);
		expect(parseContactText('Так,хочу')).toEqual({
			phones: [],
			telegrams: [],
			note: 'Відповідь без контакту: Так,хочу'
		});
	});

	it('будує безпечні посилання tel і t.me', () => {
		expect(phoneTelHref('0931234567')).toBe('tel:+380931234567');
		expect(phoneTelegramHref('0931234567')).toBe('https://t.me/+380931234567');
		expect(telegramHandleHref('@alik532')).toBe('https://t.me/alik532');
		expect(normalizeTelegramHandle('https://t.me/Alik532')).toBe('Alik532');
		expect(formatPhoneDisplay('+380931234567')).toBe('+380 93 123 45 67');
		expect(formatPhoneDisplay('+37379912185')).toBe('+373 79 912 185');
		expect(formatPhoneDisplay('+14381234567')).toBe('+1 (438) 123-4567');
	});
});
