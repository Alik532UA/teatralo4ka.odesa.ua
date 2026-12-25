/**
 * Кличний відмінок імені й по батькові — для звертання в повідомленнях.
 *
 * Правила накривають імена реєстру; те, що їм не підлягає, названо в переліках.
 * Незнайоме чуже ім'я краще лишити як є, ніж покалічити, тому все, що кінчається
 * не на приголосний, `а`, `я`, `о`, `й` чи `ь`, не відмінюється.
 */

/** Жіночі й іншомовні імена на приголосний — без змін. */
const НЕВІДМІНЮВАНІ = ['Ануш', 'Гіо', 'Іванжелін', 'Маалуф', 'Маргарет', 'Ніколь'];

const ВИНЯТКИ: Record<string, string> = {
	Ігор: 'Ігорю',
	Ілля: 'Ілле',
	Лев: 'Леве',
	Федір: 'Федоре',
	Яків: 'Якове'
};

const основа = (name: string, cut = 1) => name.slice(0, -cut);

function одна(name: string): string {
	if (НЕВІДМІНЮВАНІ.includes(name)) return name;
	if (Object.hasOwn(ВИНЯТКИ, name)) return ВИНЯТКИ[name];
	// Софія → Софіє, Дар'я → Дар'є, Майя → Майє; Соня → Соню, Леся → Лесю.
	if (/[аеєиіїйоуюя'’ь]я$/u.test(name)) return `${основа(name)}є`;
	if (name.endsWith('я')) return `${основа(name)}ю`;
	if (name.endsWith('а')) return `${основа(name)}о`;
	if (name.endsWith('о')) return `${основа(name)}е`;
	if (/[йь]$/u.test(name)) return `${основа(name)}ю`;
	if (/[гкх]$/u.test(name)) return `${name}у`;
	if (/[бвджзлмнпрстфцчшщ]$/u.test(name)) return `${name}е`;
	return name;
}

/** «Анна-Марія» відмінюється обома половинами. */
export function vocativeName(name: string): string {
	return name.split('-').map(одна).join('-');
}

export function vocativePatronymic(patronymic: string): string {
	if (/[іїІЇ]вна$/u.test(patronymic)) return `${основа(patronymic)}о`;
	if (/ич$/u.test(patronymic)) return `${patronymic}у`;
	return patronymic;
}
