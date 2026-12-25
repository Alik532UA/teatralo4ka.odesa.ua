/**
 * Повідомлення, яке адміністратор надсилає людині про її сторінку.
 *
 * Тексти затвердив автор 2026-12-25. Без представлення (у месенджері видно, хто
 * пише) і без «тут твоя сторінка» після вітання. Мова завжди українська,
 * незалежно від мови адмінки. У базу нічого не пишеться: складається з
 * реєстрів сайту в момент натискання.
 */
import { siteUrl } from '#lib/config/site';
import type { PersonEntry } from '#lib/data/personLookup';
import { vocativeName, vocativePatronymic } from './vocative';

const адреса = (path: string) => siteUrl(`${path}/`);

/** «Тетяно Валеріївно», «Маргарито» або порожньо, коли відомі лише прізвище чи ініціали. */
function звертання(person: PersonEntry): string {
	const name = person.master?.displayName || person.name;
	const words = name.split(' ');
	const first = words[0];
	const безІмені =
		words.length < 2 || first.includes('.') || first === first.toUpperCase() || / та |«/u.test(name);
	if (безІмені) return '';
	const last = person.master?.fullName?.replace(/\([^)]*\)/gu, ' ').trim().split(/\s+/u);
	const patronymic = last && last.length >= 3 && /([іїІЇ]вна|ич)$/u.test(last.at(-1)!) ? last.at(-1) : '';
	return [vocativeName(first), patronymic && vocativePatronymic(patronymic)].filter(Boolean).join(' ');
}

const добридень = (person: PersonEntry) => {
	const name = звертання(person);
	return name ? `Добрий день, ${name}!` : 'Добрий день!';
};

/** Викладач: сторінка майстра, а коли він ще й випускник — обидві. */
function викладачу(person: PersonEntry, profilePath: string): string {
	const master = `/residents/adults/${person.master!.slug}`;
	const links = [...new Set([адреса(master), адреса(profilePath)])];
	return [
		добридень(person),
		links.length > 1 ? 'На сайті школи є Ваші сторінки:' : 'На сайті школи є Ваша сторінка:',
		...links,
		'',
		'Перегляньте, будь ласка, чи все правильно: посада, предмети, фото. Напишіть мені, що виправити чи додати.'
	].join('\n');
}

function гостеві(person: PersonEntry, profilePath: string): string {
	return [
		добридень(person),
		'На сайті школи є сторінка про Вас:',
		адреса(profilePath),
		'',
		'Перегляньте, будь ласка, чи все правильно, і напишіть мені, що виправити чи додати.'
	].join('\n');
}

function зРеєстру(person: PersonEntry, profilePath: string): string {
	const kind = person.graduate?.kind;
	const вітання =
		kind === 'student'
			? 'Вітаю на «Планеті Творчості»!'
			: kind
				? 'У «Галактиці випускників» є твоя сторінка:'
				: 'Вітаю в «Галактиці випускників»!';
	const name = звертання(person);
	const lines = [
		name ? `${name}, привіт! 🥳` : 'Привіт! 🥳',
		вітання,
		адреса(profilePath),
		'',
		'Будь ласка, перевір, чи правильно наповнена твоя сторінка. Якщо щось захочеш виправити чи додати, пиши мені.'
	];
	// Без жодної вистави в анкеті кликати на «сторінки своїх вистав» нема куди.
	if (person.graduate?.playCount) {
		lines.push(
			'',
			'Також зазирни на сторінки своїх вистав: там можуть бути помилки або неповний склад, тож усі побажання й правки теж пиши мені.'
		);
	}
	return lines.join('\n');
}

/** `null` — сторінки немає, тож і надсилати нема чого. */
export function welcomeMessage(person: PersonEntry | undefined): string | null {
	if (!person?.profilePath) return null;
	if (person.master) return викладачу(person, person.profilePath);
	if (person.entityType === 'expert' || person.entityType === 'friend') return гостеві(person, person.profilePath);
	return зРеєстру(person, person.profilePath);
}
