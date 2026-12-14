import type { BetaCheck } from '../betaChecklist';

export const GALAXY_CHECKS: readonly BetaCheck[] = [
	{
		id: 'galaxy_1',
		category: { uk: 'Переліки', en: 'Listings' },
		text: {
			uk: 'Відкрийте «Вистави», «Групи», «Фестивалі», «Навчальні заклади» й «Театри». Кожен перелік мусить показати картки, а не порожнє місце й не напис про помилку.',
			en: 'Open “Plays”, “Groups”, “Festivals”, “Schools and universities” and “Theatres”. Every listing must show cards, not an empty space and not an error message.'
		},
		coverage: 'manual'
	},
	{
		id: 'galaxy_2',
		category: { uk: 'Переліки', en: 'Listings' },
		text: {
			uk: 'У полі пошуку кожного з цих переліків наберіть кілька літер назви. Список мусить звужуватися на кожну літеру, а коли не знайдено нічого — сказати про це словами, а не лишитися порожнім.',
			en: 'In the search field of each listing type a few letters of a name. The list must narrow on every letter, and when nothing is found it must say so in words rather than just go empty.'
		},
		coverage: 'manual'
	},
	{
		id: 'galaxy_3',
		category: { uk: 'Навчальні заклади', en: 'Schools' },
		text: {
			uk: 'Відкрийте будь-який навчальний заклад зі списку. Спершу мусять іти люди зі знімками, а вже за ними — ті, у кого знімка немає. Оновіть сторінку кілька разів: порядок усередині кожної з цих двох частин мусить мінятися.',
			en: 'Open any school from the list. People with photographs must come first, and only then those without. Reload the page a few times: the order inside each of those two parts must change.'
		},
		coverage: 'manual'
	},
	{
		id: 'galaxy_4',
		category: { uk: 'Навчальні заклади', en: 'Schools' },
		text: {
			uk: 'На сторінці закладу знайдіть людину, у якої вказано майстра курсу. Ім’я майстра мусить бути посиланням і відкривати його сторінку; якщо в нього є знімок — він мусить стояти поруч з ім’ям.',
			en: 'On a school page find a person with a course master named. The master’s name must be a link opening their page; if they have a photograph, it must stand next to the name.'
		},
		coverage: 'manual'
	},
	{
		id: 'galaxy_5',
		category: { uk: 'Фестивалі', en: 'Festivals' },
		text: {
			uk: 'Відкрийте фестиваль «Одеса.Театр.PRO» 2026. Унизу мусить бути розділ «Новини», а в ньому — новина про підсумки фестивалю з датою. Її заголовок мусить відкривати саму новину.',
			en: 'Open the “Odesa.Teatr.PRO” 2026 festival. At the bottom there must be a “News” section holding the story about the festival results, with its date. Its heading must open the story itself.'
		},
		coverage: 'manual'
	},
	{
		id: 'galaxy_6',
		category: { uk: 'Фестивалі', en: 'Festivals' },
		text: {
			uk: 'На сторінці фестивалю з програмкою натисніть скан програмки. Аркуш мусить відкритися на весь екран, і дрібні імена в ньому мусять читатися.',
			en: 'On a festival page that has a programme, press the scan of the programme. The sheet must open full screen, and the small names on it must be readable.'
		},
		steps: {
			uk: [
				'Перейдіть на сторінку фестивалю в розділі «Фестивалі», який має розділ програмки.',
				'Натисніть на зображення скану програмки й перевірте розбірливість тексту в повноекранному перегляді.'
			],
			en: [
				'Open a festival page under Festivals that includes a programme scan.',
				'Click the scan image and check small text legibility in fullscreen view.'
			]
		},
		coverage: 'manual',
		testid: 'festival-booklets-list'
	},
	{
		id: 'galaxy_7',
		category: { uk: 'Межа', en: 'Boundary' },
		text: {
			uk: 'Пройдіть переліки в кожній із чотирьох тем. Жоден напис — зокрема число поруч із назвою фільтра — НЕ мусить зливатися з тлом так, щоб його доводилося вгадувати.',
			en: 'Go through the listings in each of the four themes. No label — the count next to a filter name included — may blend into its background so much that you have to guess it.'
		},
		coverage: 'manual',
		negative: true
	},
	{
		id: 'galaxy_8',
		category: { uk: 'Театри', en: 'Theatres' },
		text: {
			uk: 'Відкрийте «Театри» й перейдіть до будь-якого театру. Мусить бути видно місто, країну й наших людей у ньому; посилання на сайт театру, якщо воно є, мусить відкриватися в новій вкладці.',
			en: 'Open “Theatres” and go to any theatre. The city, the country and our people there must be visible; the link to the theatre’s own site, if present, must open in a new tab.'
		},
		coverage: 'manual'
	},
	{
		id: 'galaxy_9',
		category: { uk: 'Зіркові митці', en: 'Star artists' },
		text: {
			uk: 'Відкрийте «Зіркові митці». Спробуйте всі три кнопки над переліком — «Всі», «Експертна Рада», «Викладають у випускників»: число поруч із кнопкою мусить збігтися з тим, скільки карток лишилося. Далі знайдіть Дмитра Богомазова й зайдіть на його сторінку: там мусять бути наші випускники, чий він майстер курсу, навчальний заклад і новини, де його згадали. З кожного з них має бути перехід — і назад до переліку теж.',
			en: 'Open “Star artists”. Try all three buttons above the listing — “All”, “Expert council”, “Teach our graduates”: the number next to a button must match how many cards remain. Then find Dmytro Bohomazov and open his page: it must show our graduates whose course master he is, the school, and the news that mention him. Each of those must be clickable — and there must be a way back to the listing.'
		},
		steps: {
			uk: [
				'На сторінці «Зіркові митці» (/projects/galaxy-graduates/masters/) перемкніть усі 3 фільтри та звірте числа на кнопках із кількістю карток.',
				'Зайдіть на картку «Дмитро Богомазов» та перевірте переходи на випускників, заклад, новини й посилання повернення назад.'
			],
			en: [
				'On «Star artists» (/projects/galaxy-graduates/masters/) switch all 3 filter buttons and match badge counts to visible cards.',
				'Open Dmytro Bohomazov’s profile and verify links to graduates, school, news, and the back link to the listing.'
			]
		},
		coverage: 'manual'
	},
	{
		id: 'galaxy_10',
		category: { uk: 'Зіркові друзі', en: 'Star friends' },
		text: {
			uk: 'Відкрийте «Зіркові друзі». Натисніть будь-яку картку — вона мусить розгорнутися на весь екран так, щоб можна було прочитати рукописне побажання; стрілками мусять гортатися сусідні картки. Перемкніть показ на «Список» — знімки зникнуть, імена лишаться.',
			en: 'Open “Star friends”. Press any card — it must open full screen so that the handwritten note is readable, and the arrows must move to the neighbouring cards. Switch the view to “List” — the images must go and the names must stay.'
		},
		steps: {
			uk: [
				'Відкрийте сторінку «Зіркові друзі» (/projects/galaxy-graduates/friends/) і натисніть на картку побажання.',
				'Прочитайте рукописний текст на весь екран і перегорніть стрілками сусідні картки.',
				'Закрийте перегляд і перемкніть вигляд на «Список» — мають лишитися самі імена без зображень.'
			],
			en: [
				'Open «Star friends» (/projects/galaxy-graduates/friends/) and press any card.',
				'Read the handwritten note fullscreen and navigate neighbour cards with arrows.',
				'Close preview and switch view to «List» to verify photos hide while names remain.'
			]
		},
		coverage: 'manual',
		testid: 'galaxy-friends-open-btn-raisa-nedashkivska'
	}
];
