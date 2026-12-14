import { UKRAINIAN_HOLIDAYS } from '#lib/config/ukrainianHolidays';
import type { BetaCheck } from '../betaChecklist';

export const ADMIN_CHECKS: readonly BetaCheck[] = [
	{
		id: 'admin_1',
		category: { uk: 'Вхід', en: 'Sign-in' },
		text: {
			uk: 'Введіть неправильний пароль на сторінці входу. Мусить з’явитися зрозуміле повідомлення українською, а НЕ технічний текст із назвами полів чи кодами.',
			en: 'Enter a wrong password on the sign-in page. A plain-language message must appear — NOT technical text with field names or codes.'
		},
		coverage: 'manual',
		testid: 'admin-login-submit-btn',
		negative: true
	},
	{
		id: 'admin_2',
		category: { uk: 'Вхід', en: 'Sign-in' },
		text: {
			uk: 'Натисніть кнопку показу пароля в полі. Пароль мусить стати видимим, а курсор — лишитися в тому самому місці рядка. Увімкніть CapsLock — мусить з’явитися попередження.',
			en: 'Press the reveal button in the password field. The password must become visible and the cursor must stay in the same spot. Turn CapsLock on — a warning must appear.'
		},
		coverage: 'manual',
		testid: 'admin-login-email-input'
	},
	{
		id: 'admin_3',
		category: { uk: 'Статті', en: 'Articles' },
		text: {
			uk: 'Створіть статтю, збережіть, і одразу натисніть «Зберегти» вдруге. Другий раз мусить дати зрозуміле повідомлення про зачекати, а не другу копію статті в списку.',
			en: 'Create an article, save it, then press “Save” again immediately. The second time must give a plain message asking you to wait — not a second copy of the article in the list.'
		},
		steps: {
			uk: [
				'Увійдіть в адмінку, відкрийте «Статті» → «Нова стаття» (/admin/articles/new/) і заповніть заголовок.',
				'Натисніть «Зберегти» й одразу клацніть по «Зберегти» вдруге — має з’явитися попередження замість дубля.'
			],
			en: [
				'Sign in to Admin, go to New Article (/admin/articles/new/) and enter a title.',
				'Click Save and immediately click Save a second time — expect a cooldown notice instead of a duplicate.'
			]
		},
		coverage: 'manual',
		testid: 'admin-articles-create-btn',
		negative: true
	},
	{
		id: 'admin_4',
		category: { uk: 'Статті', en: 'Articles' },
		text: {
			uk: 'Збережіть статтю, заповнивши обидві мови, і відкрийте її на сайті англійською. Мусить показатися англійський текст, а не український.',
			en: 'Save an article with both languages filled in and open it on the site in English. The English text must show, not the Ukrainian one.'
		},
		coverage: 'testable'
	},
	{
		id: 'admin_5',
		category: { uk: 'Поля дати', en: 'Date fields' },
		text: {
			uk: 'Увімкніть у САМІЙ СИСТЕМІ темне оформлення, лишивши на сайті звичайну світлу тему, і відкрийте поле дати статті. Іконка календаря мусить бути видимою на світлому полі, а не світлою на світлому.',
			en: 'Turn on dark appearance in the OPERATING SYSTEM while keeping the ordinary light theme on the site, then open an article’s date field. The calendar icon must stay visible on the light field, not light-on-light.'
		},
		coverage: 'manual'
	},
	{
		id: 'admin_6',
		category: { uk: 'Тема', en: 'Theme' },
		text: {
			uk: 'Вимкніть JavaScript у браузері (у Chrome: Налаштування > Конфіденційність > Налаштування сайтів > JavaScript) і відкрийте головну при ТЕМНОМУ оформленні системи. Сторінка мусить бути темною і читабельною; світла сторінка або темне тло зі темним текстом — дефект.',
			en: 'Turn JavaScript off in the browser (Chrome: Settings > Privacy > Site settings > JavaScript) and open the home page with the SYSTEM set to dark. The page must come up dark and readable; a light page, or a dark background with dark text, is a defect.'
		},
		coverage: 'manual'
	},
	{
		id: 'admin_7',
		category: { uk: 'Тема', en: 'Theme' },
		text: {
			uk: 'На Android-телефоні увімкніть у Chrome примусову темну тему (Налаштування > Спеціальні можливості > Примусова темна тема сайтів), оберіть на сайті ЯВНО світлу тему й відкрийте головну. Сторінка мусить лишитися світлою й виглядати так само, як на настільному браузері. Якщо браузер перефарбував її — це ДЕФЕКТ: відмова від Auto Dark Theme перестала діяти.',
			en: 'On an Android phone turn on Chrome’s force dark mode (Settings > Accessibility > Force dark mode for sites), pick the LIGHT theme on the site explicitly and open the home page. The page must stay light and look exactly as it does on a desktop. If the browser has repainted it, that is a DEFECT: the opt-out from Auto Dark Theme has stopped working.'
		},
		coverage: 'manual'
	},
	{
		id: 'admin_8',
		category: { uk: 'Заставка', en: 'Splash' },
		text: {
			uk: `Відкрийте головну з додатком ?splash=flag в адресі — тобто /?splash=flag. Заставка мусить бути прапором: синя половина згори, жовта знизу, складки тканини видно на обох. Так само мусить бути і в темній темі. Саме собою це оформлення з’являється у ${UKRAINIAN_HOLIDAYS.length} державних свят на рік, тому іншого способу подивитися його в будь-який день немає.`,
			en: `Open the home page with ?splash=flag added to the address — that is /?splash=flag. The splash must be a flag: blue half on top, yellow below, fabric folds visible on both. The dark theme must look the same. On its own this appears on ${UKRAINIAN_HOLIDAYS.length} national holidays a year, so there is no other way to see it on an ordinary day.`
		},
		coverage: 'manual'
	},
	{
		id: 'admin_9',
		category: { uk: 'Заставка', en: 'Splash' },
		text: {
			uk: 'Зайдіть НАПРЯМУ на внутрішню сторінку (наприклад /contacts/) у приватному вікні. Заставка мусить дограти до кінця — куліси розходяться в боки, — а не зникнути раптово посеред анімації.',
			en: 'Open an inner page DIRECTLY (for example /contacts/) in a private window. The splash must play through to the end — the curtains part to the sides — instead of vanishing abruptly mid-animation.'
		},
		coverage: 'testable'
	}
];

export const CALENDAR_CHECKS: readonly BetaCheck[] = [
	{
		id: 'calendar_1',
		category: { uk: 'Роки', en: 'Years' },
		text: {
			uk: 'Відкрийте /calendar/ і натисніть рік 2024–2025 праворуч від плаката (на телефоні — над ним). Плакат мусить показати семестри й канікули саме цього року, а в адресі — з’явитися ?year=2024-2025. Скопіюйте адресу й відкрийте в новій вкладці: має відкритися той самий рік.',
			en: 'Open /calendar/ and press the year 2024–2025 to the right of the poster (above it on a phone). The poster must show the semesters and breaks of that very year, and ?year=2024-2025 must appear in the address. Copy the address and open it in a new tab: the same year must open.'
		},
		steps: {
			uk: [
				'Відкрийте сторінку /calendar/ і натисніть «2024–2025» на перемикачі років праворуч (над плакатом на телефоні).',
				'Перевірте наявність ?year=2024-2025 в адресі й відкрийте скопійоване посилання в новій вкладці.'
			],
			en: [
				'Open /calendar/ and press «2024–2025» on the year switcher.',
				'Verify ?year=2024-2025 appears in the URL and reopen the copied URL in a new tab.'
			]
		},
		coverage: 'covered',
		test: 'e2e/calendar.spec.ts',
		testid: 'calendar-year-2024-2025-link'
	},
	{
		id: 'calendar_2',
		category: { uk: 'Фон', en: 'Background' },
		text: {
			uk: 'Натисніть круглу кнопку з палітрою збоку сторінки й виберіть інший фон, потім зсуньте повзунок розмиття. Фон плаката мусить змінюватися одразу, а назви місяців і числа — лишатися читабельними на кожному з фонів.',
			en: 'Press the round palette button at the side of the page and pick another background, then move the blur slider. The poster background must change at once, and the month names and numbers must stay readable on every background.'
		},
		steps: {
			uk: [
				'На сторінці /calendar/ натисніть круглу кнопку палітри збоку екрана.',
				'Виберіть інший фон і порухайте повзунок розмиття, перевіряючи контраст місяців і чисел.'
			],
			en: [
				'On /calendar/, click the circular palette button along the side edge.',
				'Select a different background and drag the blur slider while checking label legibility.'
			]
		},
		coverage: 'manual',
		testid: 'calendar-theme-open-btn'
	},
	{
		id: 'calendar_3',
		category: { uk: 'Повний екран', en: 'Fullscreen' },
		text: {
			uk: 'Натисніть кнопку повного екрана під перемикачем років — на комп’ютері й окремо на iPhone. Лишитися мусить сам плакат на весь екран і кругла кнопка фону збоку, без шапки й підвалу сайту, а кнопка «Згорнути» в правому верхньому куті мусить повернути сторінку як була.',
			en: 'Press the fullscreen button under the year switcher — on a computer and separately on an iPhone. Only the poster and the round background button at the side must remain, filling the screen without the site header and footer, and the “Exit fullscreen” button in the top right corner must bring the page back as it was.'
		},
		steps: {
			uk: [
				'Натисніть кнопку повного екрана під перемикачем років (перевірте на комп’ютері та iPhone).',
				'Переконайтеся, що шапка й підвал сховані, а натискання «Згорнути» у верхньому правому куті повертає звичайний вигляд.'
			],
			en: [
				'Click the fullscreen button below the year switcher (test on desktop and iPhone).',
				'Verify header/footer disappear and clicking «Exit fullscreen» in the top right restores normal layout.'
			]
		},
		coverage: 'manual',
		testid: 'calendar-fullscreen-btn'
	},
	{
		id: 'calendar_4',
		category: { uk: 'Друк', en: 'Printing' },
		text: {
			uk: 'Надрукуйте сторінку (Ctrl+P або «Друк» у меню браузера) і подивіться попередній перегляд. Плакат мусить уміститися на ОДИН аркуш A4 альбомом; на аркуші не мусить бути ні шапки й підвалу сайту, ні кнопок років, ні панелі фону.',
			en: 'Print the page (Ctrl+P or “Print” in the browser menu) and look at the preview. The poster must fit on ONE landscape A4 sheet; the sheet must not show the site header and footer, the year buttons or the background panel.'
		},
		coverage: 'manual',
		negative: true
	}
];
