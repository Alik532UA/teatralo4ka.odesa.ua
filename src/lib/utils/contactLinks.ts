import { isSafeUrl } from './safeUrl';

export interface ParsedContact {
	phones: string[];
	telegrams: string[];
	note: string;
}

const NON_CONTACT_TEXTS = new Set(['так,хочу', 'так, хочу', 'так', 'ні', '-']);

const stripInvisible = (s: string) => s.replace(/[\u200B-\u200D\uFEFF]/g, '');

const TG_LINK_RE = /(?:https?\s*:\s*\/\/\s*)?(?:t|telegram)\.(?:me|dog)\s*\/\s*@*\s*([A-Za-z][A-Za-z0-9_]{2,63})/gi;
const TG_AT_RE = /(?<![A-Za-z0-9_.])@+\s*([A-Za-z][A-Za-z0-9_]{2,63})(?!\.[A-Za-z]{2,})/g;
const PHONE_RE = /(\+?\s*\d[\d\s\-().]{6,}\d)/g;

/**
 * Нормалізує телефон до формату `+<код><номер>`.
 * Якщо міжнародного коду немає, підставляє `+380`.
 */
export function normalizePhoneNumber(raw: string): string | null {
	const trimmed = stripInvisible(raw).trim();
	if (!trimmed) return null;

	const compact = trimmed.replace(/[\s\-().]/g, '');
	if (!compact) return null;

	if (compact.startsWith('+')) {
		const digits = compact.slice(1).replace(/\D/g, '');
		return digits.length >= 7 && digits.length <= 15 ? `+${digits}` : null;
	}

	const digits = compact.replace(/\D/g, '');
	if (digits.length < 7 || digits.length > 15) return null;

	if (digits.startsWith('0380') && digits.length === 13) return `+${digits.slice(1)}`;
	if (digits.startsWith('380') && digits.length === 12) return `+${digits}`;
	if (digits.startsWith('0') && digits.length === 10) return `+38${digits}`;
	if (digits.length === 9 && /^[35679]/.test(digits)) return `+380${digits}`;

	return `+${digits}`;
}

/** Читабельне форматування українських та міжнародних номерів. */
export function formatPhoneDisplay(phone: string): string {
	const n = normalizePhoneNumber(phone) ?? phone.trim();
	if (/^\+380\d{9}$/.test(n)) {
		return `+380 ${n.slice(4, 6)} ${n.slice(6, 9)} ${n.slice(9, 11)} ${n.slice(11, 13)}`;
	}
	if (/^\+1\d{10}$/.test(n)) {
		return `+1 (${n.slice(2, 5)}) ${n.slice(5, 8)}-${n.slice(8, 12)}`;
	}
	const m3 = /^\+(373|420|38[0-9]|48)(\d{6,10})$/.exec(n);
	if (m3) {
		const [, cc, rest] = m3;
		if (rest.length === 8) return `+${cc} ${rest.slice(0, 2)} ${rest.slice(2, 5)} ${rest.slice(5)}`;
		if (rest.length === 9) return `+${cc} ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`;
	}
	const gen = /^\+(\d{2,3})(\d{6,11})$/.exec(n);
	if (gen) {
		const grouped = gen[2].replace(/(\d{3})(?=\d)/g, '$1 ');
		return `+${gen[1]} ${grouped}`;
	}
	return n;
}

export function normalizeTelegramHandle(raw: string): string | null {
	let s = stripInvisible(raw).trim();
	if (!s) return null;
	const urlMatch = /(?:https?\s*:\s*\/\/\s*)?(?:t|telegram)\.(?:me|dog)\s*\/\s*@*\s*([A-Za-z][A-Za-z0-9_]{2,63})/i.exec(s);
	if (urlMatch) s = urlMatch[1];
	s = s.replace(/^@+\s*/, '').replace(/[.,;:!?)\]]+$/, '').trim();
	return /^[A-Za-z][A-Za-z0-9_]{2,63}$/.test(s) ? s : null;
}

export function phoneTelHref(phone: string): string {
	const normalized = normalizePhoneNumber(phone);
	const candidate = normalized ? `tel:${normalized}` : '';
	return isSafeUrl(candidate) ? candidate : '#';
}

export function phoneTelegramHref(phone: string): string {
	const normalized = normalizePhoneNumber(phone);
	const candidate = normalized ? `https://t.me/${normalized}` : '';
	return isSafeUrl(candidate) ? candidate : '#';
}

export function telegramHandleHref(handle: string): string {
	const clean = normalizeTelegramHandle(handle);
	const candidate = clean ? `https://t.me/${clean}` : '';
	return isSafeUrl(candidate) ? candidate : '#';
}

/**
 * Розбирає довільний рядок із Google Forms, анкети чи буфера обміну
 * на структурований список телефонів, Telegram-хендлів і примітку.
 */
export function parseContactText(raw: string): ParsedContact {
	const trimmed = stripInvisible(raw).trim();
	if (!trimmed) return { phones: [], telegrams: [], note: '' };

	if (NON_CONTACT_TEXTS.has(trimmed.toLowerCase())) {
		return { phones: [], telegrams: [], note: `Відповідь без контакту: ${trimmed}` };
	}

	const phones: string[] = [];
	const telegrams: string[] = [];
	const addPhone = (val: string | null) => {
		if (val && !phones.includes(val)) phones.push(val);
	};
	const addTg = (val: string | null) => {
		if (val && !telegrams.some((x) => x.toLowerCase() === val.toLowerCase())) telegrams.push(val);
	};

	let work = trimmed;

	for (const m of work.matchAll(TG_LINK_RE)) {
		addTg(normalizeTelegramHandle(m[1]));
	}
	work = work.replace(TG_LINK_RE, ' ');

	for (const m of work.matchAll(TG_AT_RE)) {
		addTg(normalizeTelegramHandle(m[1]));
	}
	work = work.replace(TG_AT_RE, ' ');

	for (const m of work.matchAll(PHONE_RE)) {
		addPhone(normalizePhoneNumber(m[1]));
	}
	work = work.replace(PHONE_RE, ' ');

	const cleaned = work
		.replace(/[,;/()[\]]+/g, ' ')
		.replace(
			/(?<![\p{L}\p{N}_])(?:телеграм|телеграмм|telegram|тг|tg|вайбер|viber|ватсап|вотсап|whatsapp|телефон|тел|phone|моб|або|или)(?![\p{L}\p{N}_])/giu,
			' '
		)
		.replace(/[-:.]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

	if (cleaned) {
		if (/^[A-Za-z][A-Za-z0-9_]{3,63}$/.test(cleaned)) {
			addTg(cleaned);
			return { phones, telegrams, note: '' };
		}
		return { phones, telegrams, note: cleaned };
	}

	return { phones, telegrams, note: '' };
}
