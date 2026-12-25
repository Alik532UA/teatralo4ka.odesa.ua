// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ALL_PEOPLE, resolvePersonByRef } from '#lib/data/personLookup';
import { vocativeName, vocativePatronymic } from './vocative';
import { welcomeMessage } from './welcomeMessage';

describe('кличний відмінок', () => {
	it.each([
		['Маргарита', 'Маргарито'],
		['Софія', 'Софіє'],
		['Дар’я', 'Дар’є'],
		['Соня', 'Соню'],
		['Ілля', 'Ілле'],
		['Андрій', 'Андрію'],
		['Василь', 'Василю'],
		['Дмитро', 'Дмитре'],
		['Богдан', 'Богдане'],
		['Олег', 'Олегу'],
		['Марк', 'Марку'],
		['Ігор', 'Ігорю'],
		['Федір', 'Федоре'],
		['Ніколь', 'Ніколь'],
		['Дженні', 'Дженні'],
		['Гіо', 'Гіо'],
		['Анна-Марія', 'Анно-Маріє']
	])('%s → %s', (name, expected) => {
		expect(vocativeName(name)).toBe(expected);
	});

	it('по батькові', () => {
		expect(vocativePatronymic('Валеріївна')).toBe('Валеріївно');
		expect(vocativePatronymic('Федорович')).toBe('Федоровичу');
	});
});

describe('повідомлення про сторінку', () => {
	const margo = resolvePersonByRef({ graduateId: 'marharyta-zhovnenko' });

	it('випускник: звертання, вітання, посилання, два прохання, без представлення', () => {
		expect(welcomeMessage(margo)).toBe(
			[
				'Маргарито, привіт! 🥳',
				'Вітаю в «Галактиці випускників»!',
				'https://teatralo4ka.odesa.ua/projects/galaxy-graduates/margotcine/',
				'',
				'Будь ласка, перевір, чи правильно наповнена твоя сторінка. Якщо щось захочеш виправити чи додати, пиши мені.',
				'',
				'Також зазирни на сторінки своїх вистав: там можуть бути помилки або неповний склад, тож усі побажання й правки теж пиши мені.'
			].join('\n')
		);
	});

	it('учня вітає на Планеті, викладача — на «Ви» з по батькові', () => {
		const student = ALL_PEOPLE.find((p) => p.graduateKind === 'student');
		expect(welcomeMessage(student)).toContain('Вітаю на «Планеті Творчості»!');

		const teacher = resolvePersonByRef({ entityType: 'master', entityId: 'fedir-tkach' });
		expect(welcomeMessage(teacher)).toContain('Добрий день, Федоре Федоровичу!');
	});

	it('кожна людина реєстру має повідомлення з посиланням і без «undefined»', () => {
		const bad = ALL_PEOPLE.filter((p) => {
			const text = welcomeMessage(p);
			return !text?.includes('https://teatralo4ka.odesa.ua/') || /undefined|null/u.test(text);
		}).map((p) => p.key);
		expect(bad).toEqual([]);
	});

	it('без пов’язаної людини повідомлення немає', () => {
		expect(welcomeMessage(undefined)).toBeNull();
	});
});
