import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { PIN_ALPHABET } from '../../../src/lib/ratings/schemas/index.ts';

const SCRYPT_PARAMS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 32;

/** Нормалізація введеного PIN (верхній регістр, без пробілів і дефісів). */
export function normalizePin(raw: string): string {
	return raw.toUpperCase().replace(/[\s-]+/g, '');
}

/** Перевірка формату PIN (6 символів з алфавіту 32 знаків). */
export function isValidPinFormat(raw: string): boolean {
	const pin = normalizePin(raw);
	return pin.length === 6 && [...pin].every((ch) => PIN_ALPHABET.includes(ch));
}

/** Криптостійка генерація 6-символьного PIN (`crypto.randomInt`). */
export function generatePin(): string {
	let out = '';
	for (let i = 0; i < 6; i += 1) {
		out += PIN_ALPHABET[randomInt(0, PIN_ALPHABET.length)];
	}
	return out;
}

/** Випадкова сіль (16 байт, base64). */
export function generateSalt(): string {
	return randomBytes(16).toString('base64');
}

/** scrypt(pin, salt) → HMAC-SHA256(pepper, derived). */
export function hashPin(pin: string, saltBase64: string, pepper: string): string {
	const normalized = normalizePin(pin);
	const salt = Buffer.from(saltBase64, 'base64');
	const derived = scryptSync(normalized, salt, KEYLEN, SCRYPT_PARAMS);
	return createHmac('sha256', pepper).update(derived).digest('base64');
}

/** Порівняння за сталий час (`timingSafeEqual`). */
export function verifyPin(
	pin: string,
	saltBase64: string,
	expectedHashBase64: string,
	pepper: string
): boolean {
	const actual = Buffer.from(hashPin(pin, saltBase64, pepper), 'base64');
	const expected = Buffer.from(expectedHashBase64, 'base64');
	if (actual.length !== expected.length) return false;
	return timingSafeEqual(actual, expected);
}

/** Фіктивний scrypt для вирівнювання часу відповіді при неіснуючому викладачі (SEC-07). */
export function dummyPinCheck(pin: string, pepper: string): void {
	const fakeSalt = Buffer.alloc(16, 7).toString('base64');
	hashPin(pin, fakeSalt, pepper);
}

/** Односторонній хеш IP-адреси для м'якого ліміту (без зберігання самого IP). */
export function hashIp(ip: string, pepper: string): string {
	return createHmac('sha256', pepper).update(ip || 'unknown').digest('hex').slice(0, 16);
}
