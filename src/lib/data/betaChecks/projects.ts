import type { BetaCheck } from '../betaChecklist';

export const PROJECTS_CHECKS: readonly BetaCheck[] = [
	{
		id: 'projects_1',
		category: { uk: 'Галактика', en: 'Galaxy' },
		text: {
			uk: 'Відкрийте «Галактику випускників». Імена мусять летіти по всьому екрані, і жодне НЕ мусить перетинати край — тобто обрізаних імен бути не мусить.',
			en: 'Open the “Graduates galaxy”. Names must drift across the whole screen, and none may cross the edge — no clipped names.'
		},
		coverage: 'testable',
		negative: true
	},
	{
		id: 'projects_2',
		category: { uk: 'Галактика', en: 'Galaxy' },
		text: {
			uk: 'Наведіть курсор на одне ім’я в галактиці. Зупинитися мусить лише воно; решта імен мусить летіти далі.',
			en: 'Hover one name in the galaxy. Only that one must stop; the rest must keep drifting.'
		},
		coverage: 'manual'
	},
	{
		id: 'projects_3',
		category: { uk: 'Усі випускники', en: 'All graduates' },
		text: {
			uk: 'На сторінці «Галактика випускників» натисніть кнопку «Усі випускники» (з лупою) і почніть друкувати прізвище. Список мусить звужуватися на кожну літеру, а роки — лишатися підписами розділів.',
			en: 'On the “Graduates galaxy” page, press the “All graduates” button (with a magnifier) and start typing a surname. The list must narrow with every letter, while the years stay as section headings.'
		},
		steps: {
			uk: [
				'Відкрийте сторінку «Галактика випускників» та натисніть кнопку «Усі випускники» (з лупою) на панелі керування.',
				'У полі пошуку наберіть кілька літер прізвища й перевірте, що список звужується, а роки лишаються заголовками.'
			],
			en: [
				'Open the «Graduates galaxy» page and press «All graduates» (magnifier icon) in the controls.',
				'Type a few letters of a surname and verify the list filters while graduation years stay as headings.'
			]
		},
		coverage: 'covered',
		test: 'e2e/galaxy-roster.spec.ts',
		testid: 'galaxy-open-roster-btn'
	},
	{
		id: 'projects_4',
		category: { uk: 'Старі адреси', en: 'Old addresses' },
		text: {
			uk: 'Відкрийте адресу teatralo4ka.odesa.ua/fest-odesa-teatr-pro. Вас мусить перекинути на сторінку «Театр PRO», а не показати порожню сторінку.',
			en: 'Open teatralo4ka.odesa.ua/fest-odesa-teatr-pro. You must be redirected to the “Teatr PRO” page instead of seeing an empty page.'
		},
		coverage: 'covered',
		test: 'e2e/redirects.spec.ts'
	},
	{
		id: 'projects_5',
		category: { uk: 'Показ анкет', en: 'Slideshow' },
		testid: 'galaxy-slideshow-stop-btn',
		text: {
			uk: 'Запустіть показ анкет у галактиці, дочекайтеся другої-третьої людини й натисніть «Спинити показ» у рядку налаштувань. На екрані мусить лишитися сама галактика: ні відкритої анкети, ні повноекранного режиму лишатися НЕ мусить.',
			en: 'Start the graduate slideshow in the galaxy, wait for the second or third person and press “Stop the slideshow” in the settings row. Only the galaxy itself must remain: no open profile card and no full-screen mode may stay behind.'
		},
		steps: {
			uk: [
				'У «Галактиці випускників» запустіть показ анкет і дочекайтеся 2–3-го профілю.',
				'Натисніть «Спинити показ» у верхньому рядку керування й перевірте, що зникла і анкета, і повноекранний режим.'
			],
			en: [
				'Start the slideshow in «Graduates galaxy» and wait until the 2nd or 3rd profile.',
				'Press «Stop the slideshow» in the bar and confirm both the profile card and fullscreen close.'
			]
		},
		coverage: 'manual',
		negative: true
	},
	{
		id: 'projects_6',
		category: { uk: 'Показ анкет', en: 'Profile slideshow' },
		text: {
			uk: 'Пустіть показ анкет і просто на ходу перемкніть «Кого показувати» на «З закладом освіти або театром». Наступні анкети мусять бути лише тих, у кого заклад або театр справді вказані.',
			en: 'Start the profile slideshow and switch “Who to show” to “With a school or a theatre” while it runs. The profiles that follow must be only of people who really have a school or a theatre listed.'
		},
		steps: {
			uk: [
				'Запустіть показ анкет у галактиці.',
				'Не зупиняючи показ, виберіть у списку «Кого показувати» варіант «З закладом освіти або театром» і перевірте кілька наступних анкет.'
			],
			en: [
				'Start the profile slideshow in the galaxy.',
				'While running, change «Who to show» to «With a school or a theatre» and check several subsequent profiles.'
			]
		},
		coverage: 'manual',
		testid: 'galaxy-slideshow-filter-select'
	},
	{
		id: 'projects_7',
		category: { uk: 'Показ анкет', en: 'Profile slideshow' },
		text: {
			uk: 'Подивіться показ хвилину поспіль. Анкета мусить з’являтися одразу цілою: змісту, який дописується за мить після появи й зсуває все вниз, бути НЕ мусить.',
			en: 'Watch the slideshow for a minute. Each profile must appear complete at once: there must be NO content that arrives a moment later and pushes everything down.'
		},
		coverage: 'manual',
		negative: true
	},
	{
		id: 'projects_8',
		category: { uk: 'Анкета', en: 'Profile' },
		text: {
			uk: 'Відкрийте анкету людини, у якої є розділ «Фотографії». Знімки мусять гортатися стрілками, а крапки під ними мусять лишатися круглими навіть тоді, коли знімків кілька десятків. Натисніть будь-який — мусить відкритися на весь екран.',
			en: 'Open the profile of someone who has a “Photographs” section. The shots must be flipped with arrows, and the dots beneath them must stay round even when there are dozens of shots. Press any one — it must open full screen.'
		},
		coverage: 'manual',
		testid: 'galaxy-card-gallery-card'
	},
	{
		id: 'projects_9',
		category: { uk: 'Анкета', en: 'Questionnaire' },
		text: {
			uk: 'Натисніть «Заповнити анкету» на сторінці «Планета Творчості» або відкрийте анкету випускника. Перемкніть режими «Поетапно», «Усі поля» та «У месенджер», пройдіть кроки й переконайтеся, що введені поля зберігаються при оновленні сторінки.',
			en: 'Press “Fill out questionnaire” on the “Planet of Creativity” page or open the graduate questionnaire. Switch between “Step-by-step”, “All fields” and “Messenger” modes, walk through the steps and make sure your entered fields stay saved after reloading the page.'
		},
		steps: {
			uk: [
				'Відкрийте сторінку «Планета Творчості» (/projects/creativity-planet/) та натисніть «Заповнити анкету».',
				'Перемкніть вкладки «Поетапно», «Усі поля» й «У месенджер» та введіть кілька символів у поля.',
				'Оновіть сторінку (F5) і перевірте, що чернетка збереглася.'
			],
			en: [
				'Open «Planet of Creativity» (/projects/creativity-planet/) and click «Fill out questionnaire».',
				'Switch across «Step-by-step», «All fields», and «Messenger» modes and enter some test text.',
				'Reload the page (F5) and verify the entered fields persist.'
			]
		},
		coverage: 'manual',
		testid: 'creativity-planet-form-btn'
	}
];
