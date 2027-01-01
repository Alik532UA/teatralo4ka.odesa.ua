/**
 * Порівняння назв і кодів із файлу, який писала людина або AI: латинські двійники
 * кириличних літер («2E-1» замість «2Е-1»), різні апострофи й зайві пробіли не
 * мають створювати другу групу чи другого учня.
 */

const LOOKALIKES: Record<string, string> = {
	A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', I: 'І', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х',
	a: 'а', c: 'с', e: 'е', i: 'і', o: 'о', p: 'р', x: 'х', y: 'у'
};

const toCyrillic = (value: string) => [...value].map((ch) => LOOKALIKES[ch] ?? ch).join('');

/** Латинську літеру замінюємо лише в слові, де вже є кирилиця: «John» лишається «John». */
export function cleanName(value: string): string {
	return value
		.normalize('NFC')
		.replace(/[’ʼ‘`´]/g, "'")
		.replace(/\s+/g, ' ')
		.trim()
		.split(' ')
		.map((word) => (/[\u0400-\u04FF]/.test(word) ? toCyrillic(word) : word))
		.join(' ');
}

export function nameKey(value: string): string {
	return cleanName(value)
		.replace(/\([^)]*\)/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.toLocaleLowerCase('uk');
}

/** Код групи завжди кириличний: «2E-1» → «2Е-1», «3MT-11» → «3МТ-11». */
export function cleanGroupCode(value: string): string {
	return toCyrillic(value.normalize('NFC').replace(/\s+/g, ''));
}

export function groupCodeKey(value: string): string {
	return cleanGroupCode(value).toLocaleLowerCase('uk');
}

/** «Прізвище Ім'я По батькові» → «Прізвище І.П.»; дівоче прізвище в дужках відкидається. */
export function shortNameOf(fullName: string): string {
	const [last, ...rest] = cleanName(fullName).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
	const initials = rest.map((part) => `${part[0]}.`).join('');
	return initials ? `${last} ${initials}` : last;
}

const TRANSLIT: Record<string, string> = {
	а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i',
	к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch',
	ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'e', ъ: ''
};

export function slugFromName(value: string): string {
	return (
		[...nameKey(value)]
			.map((ch) => TRANSLIT[ch] ?? ch)
			.join('')
			.replace(/'/g, '')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 60) || 'teacher'
	);
}

/** FNV-1a: стабільний короткий відбиток без `node:crypto` (модуль спільний із браузером). */
export function fingerprint(value: string): string {
	let a = 0x811c9dc5;
	let b = 0x1000193;
	for (let i = 0; i < value.length; i += 1) {
		const code = value.charCodeAt(i);
		a = Math.imul(a ^ code, 0x01000193) >>> 0;
		b = Math.imul(b ^ code, 0x85ebca6b) >>> 0;
	}
	return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
