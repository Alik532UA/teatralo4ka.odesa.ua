import type { BetaCheck } from '../betaChecklist';

export const COMMON_CHECKS: readonly BetaCheck[] = [
	{
		id: 'common_1',
		category: { uk: 'Теми', en: 'Themes' },
		text: {
			uk: 'Натисніть кнопку налаштувань у шапці (шестерня). Мусить відкритися панель, у ній — дві мови й чотири теми, поточні позначені. Вибір теми одразу міняє кольори сторінки.',
			en: 'Press the settings button in the header (the gear). A panel must open with two languages and four themes, the current ones marked. Picking a theme changes the page colours at once.'
		},
		steps: {
			uk: [
				'У правому краї шапки натисніть іконку налаштувань (шестерню).',
				'Переконайтеся, що в панелі показані 2 мови й 4 теми з позначеним поточним вибором у кожній групі.',
				'Натисніть іншу тему й перевірте, що кольори сторінки змінилися одразу.'
			],
			en: [
				'Click the settings gear button on the right side of the header.',
				'Verify two languages and four themes appear with the current selection marked in each.',
				'Select another theme and confirm page colours update immediately.'
			]
		},
		coverage: 'manual',
		testid: 'header-settings-btn'
	},
	{
		id: 'common_7',
		category: { uk: 'Теми', en: 'Themes' },
		text: {
			uk: 'На комп’ютері наведіть курсор на кнопку теми, якою ЗАРАЗ не користуєтесь, і не натискайте. Сторінка мусить показати цю тему цілком, а щойно ви заберете курсор — повернутися до попередньої. Самі кнопки тем мусять бути пофарбовані кожна під СВОЮ тему, а не всі під поточну.',
			en: 'On a desktop, hover the button of a theme you are NOT using and do not click. The page must show that theme in full, and return to the previous one as soon as the pointer leaves. The theme buttons themselves must each be coloured in THEIR OWN theme, not all in the current one.'
		},
		steps: {
			uk: [
				'Відкрийте шестерню в шапці й погляньте на 4 кнопки тем: кожна має бути пофарбована під свою тему.',
				'Наведіть курсор на неактивну тему без натискання і заберіть курсор назад, перевіривши передперегляд та повернення.'
			],
			en: [
				'Open Settings in the header and confirm each theme button uses its own palette.',
				'Hover an inactive theme without clicking, then move the pointer away to verify preview and restoration.'
			]
		},
		coverage: 'manual',
		testid: 'settings-theme-options-list'
	},
	{
		id: 'common_2',
		category: { uk: 'Теми', en: 'Themes' },
		text: {
			uk: 'Увімкніть темну тему й оновіть сторінку. Світлого блимання на першому кадрі бути НЕ мусить — сторінка мусить з’явитися вже темною.',
			en: 'Switch to the dark theme and reload the page. There must be NO light flash on the first frame — the page must appear dark already.'
		},
		steps: {
			uk: [
				'Відкрийте шестерню в шапці й оберіть темну тему.',
				'Натисніть F5 (оновлення сторінки) і простежте, щоб на першому кадрі не було білого спалаху.'
			],
			en: [
				'Open header settings and pick the dark theme.',
				'Reload the page (F5) and confirm there is no light flash before the dark theme appears.'
			]
		},
		coverage: 'manual',
		negative: true
	},
	{
		id: 'common_3',
		category: { uk: 'Мова', en: 'Language' },
		text: {
			uk: 'Натисніть EN у панелі налаштувань. В адресі мусить з’явитися /en/, а текст сторінки — стати англійським. Натисніть УКР — адреса мусить повернутися без префікса.',
			en: 'Press EN in the settings panel. The address must gain /en/ and the page text must switch to English. Press the Ukrainian button — the address must go back without the prefix.'
		},
		steps: {
			uk: [
				'У відкритій панелі налаштувань натисніть EN і перевірте /en/ в адресі та англійський текст сторінки.',
				'Знову відкрийте налаштування, натисніть УКР і переконайтеся, що префікс /en/ зник.'
			],
			en: [
				'In the settings panel press EN and check the /en/ URL prefix and English copy.',
				'Reopen settings, press Ukrainian, and verify the /en/ prefix is removed.'
			]
		},
		coverage: 'testable',
		testid: 'lang-en-btn'
	},
	{
		id: 'common_4',
		category: { uk: 'Клавіатура', en: 'Keyboard' },
		text: {
			uk: 'Не торкаючись мишки, пройдіть сторінку клавішею Tab від самого початку. На кожному кроці мусить бути видно, що саме зараз вибрано, і перший крок мусить давати посилання «Перейти до основного вмісту».',
			en: 'Without touching the mouse, walk the page with Tab from the very start. At every step it must be visible what is selected, and the first step must offer a “skip to main content” link.'
		},
		coverage: 'manual'
	},
	{
		id: 'common_5',
		category: { uk: 'Посилання', en: 'Links' },
		text: {
			uk: 'Пройдіть усіма посиланнями підвалу. Жодне НЕ мусить приводити на сторінку «Сторінку не знайдено».',
			en: 'Follow every link in the footer. None of them must land on a “page not found” screen.'
		},
		coverage: 'covered',
		test: 'scripts/check-links.ts',
		negative: true
	},
	{
		id: 'common_6',
		category: { uk: 'Пошта', en: 'Email' },
		text: {
			uk: 'Натисніть адресу пошти в підвалі. Замість поштової програми мусить з’явитися підказка біля самої адреси про те, що адресу скопійовано, і в буфері мусить справді бути адреса.',
			en: 'Press the email address in the footer. Instead of a mail client, a hint must appear next to the address itself saying it was copied — and the clipboard must really hold the address.'
		},
		steps: {
			uk: [
				'Прокрутіть сторінку до підвалу та натисніть на контактну адресу електронної пошти.',
				'Перевірте появу підказки біля адреси й вставте текст у будь-яке поле для перевірки буфера.'
			],
			en: [
				'Scroll to the footer and click the email address.',
				'Confirm the inline copied hint appears next to the address and paste from clipboard to verify.'
			]
		},
		coverage: 'covered',
		test: 'e2e/email-toast.spec.ts',
		testid: 'footer-email-link'
	},
	{
		id: 'common_8',
		category: { uk: 'Нескінченна головна', en: 'Endless home page' },
		text: {
			uk: 'На комп’ютері гортайте головну колесом донизу, не зупиняючись. Після галереї сторінка мусить продовжитися власним початком і піти на нове коло — без стрибка вмісту, без миготіння й без паузи. Те саме вгору: від шапки мусить відкритися кінець сторінки.',
			en: 'On a desktop, scroll the home page down with the wheel without stopping. After the gallery it must continue with its own beginning and start a new lap — with no content jump, no flicker and no pause. The same upwards: scrolling up from the header must reveal the end of the page.'
		},
		coverage: 'manual'
	},
	{
		id: 'common_9',
		category: { uk: 'Нескінченна головна', en: 'Endless home page' },
		text: {
			uk: 'Зупиніться на переході — коли вгорі екрана ще кінець сторінки, а внизу вже її початок. Знімки й посилання в НИЖНІЙ половині екрана там відкриватися НЕ мусять, і круглої стрілки «нагору» в кутку бути не мусить. Догорніть ще на один екран — усе нижнє мусить знову працювати.',
			en: 'Stop at the joint — where the top of the screen still shows the end of the page and the bottom already shows its beginning. Photos and links in the LOWER half must NOT open there, and the round “back to top” arrow must be absent. Scroll one more screen — everything below must work again.'
		},
		coverage: 'manual',
		negative: true
	},
	{
		id: 'common_10',
		category: { uk: 'Нескінченна головна', en: 'Endless home page' },
		text: {
			uk: 'Пройдіть головну десять кіл поспіль. Десяте коло мусить гортатися так само швидко, як перше, а вкладка браузера — не важчати й не сповільнюватися.',
			en: 'Go through the home page for ten laps in a row. The tenth lap must scroll just as fast as the first, and the browser tab must not grow heavier or slow down.'
		},
		coverage: 'manual'
	},
	{
		id: 'common_11',
		category: { uk: 'Пошук', en: 'Search' },
		text: {
			uk: 'Не відкриваючи нічого мишкою, натисніть на клавіатурі «S». Мусить відкритися пошук, і курсор мусить одразу стояти в його полі. Те саме мусить спрацювати й тоді, коли на клавіатурі зараз українська розкладка.',
			en: 'Without opening anything with the mouse, press “S” on the keyboard. Search must open with the cursor already in its field. The same must work when the keyboard is currently in a non-Latin layout.'
		},
		coverage: 'manual',
		testid: 'header-search-btn'
	},
	{
		id: 'common_12',
		category: { uk: 'Пошук', en: 'Search' },
		text: {
			uk: 'Наберіть у пошуку кілька літер і, не чіпаючи стрілок, натисніть Enter. Мусить відкритися той результат, який підсвічений першим.',
			en: 'Type a few letters into search and, without touching the arrow keys, press Enter. The result highlighted first must open.'
		},
		steps: {
			uk: [
				'Відкрийте пошук через кнопку лупи в шапці або клавішу «S».',
				'Введіть кілька літер (наприклад, «театр») і натисніть Enter, не торкаючись стрілок.'
			],
			en: [
				'Open search via the magnifier button in the header or by pressing «S».',
				'Type a few letters and press Enter without using arrow keys to confirm the highlighted first hit opens.'
			]
		},
		coverage: 'manual',
		testid: 'header-search-btn'
	},
	{
		id: 'common_13',
		category: { uk: 'Пошук', en: 'Search' },
		text: {
			uk: 'Наберіть у пошуку слово з ОДНІЄЮ помилковою літерою — наприклад «ляпоси» замість «ляпаси». Потрібне мусить знайтися попри помилку.',
			en: 'Type a word with ONE wrong letter into search — for example “teatre” instead of “theatre”. What you were looking for must still be found.'
		},
		coverage: 'manual'
	}
];
