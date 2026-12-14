import type { BetaCheck } from '../betaChecklist';

export const PAGES_CHECKS: readonly BetaCheck[] = [
	{
		id: 'pages_1',
		category: { uk: 'Вміст', en: 'Content' },
		text: {
			uk: 'Відкрийте «Про школу», «Історію» та «Вступ». Кожна мусить показати текст, а не порожню сторінку й не напис «Завантаження…», що лишився назавжди.',
			en: 'Open “About”, “History” and “Admission”. Each must show text — not an empty page and not a “Loading…” caption that stays forever.'
		},
		coverage: 'covered',
		test: 'e2e/smoke.spec.ts'
	},
	{
		id: 'pages_2',
		category: { uk: 'Вузький екран', en: 'Narrow screen' },
		text: {
			uk: 'Відкрийте «Контакти» на телефоні (або звузьте вікно до ширини телефона). Жоден текст НЕ мусить вилазити за край екрана, і сторінка НЕ мусить прокручуватися вбік.',
			en: 'Open “Contacts” on a phone (or narrow the window to phone width). No text must run off the edge, and the page must NOT scroll sideways.'
		},
		coverage: 'manual',
		negative: true
	},
	{
		id: 'pages_3',
		category: { uk: 'Читабельність', en: 'Readability' },
		text: {
			uk: 'Переберіть усі чотири теми на сторінці «Відділення: театральне». Кожен напис мусить лишатися читабельним — жоден НЕ мусить зливатися з тлом.',
			en: 'Go through all four themes on the “Theatre department” page. Every caption must stay readable — none may blend into the background.'
		},
		coverage: 'testable',
		negative: true
	},
	{
		id: 'pages_4',
		category: { uk: 'Світлини', en: 'Photos' },
		text: {
			uk: 'Відкрийте «Про школу» й натисніть будь-яку світлину галереї. Мусить відкритися велике зображення, ліворуч — стрічка квадратних прев’ю з підсвіченою поточною; колесо миші гортає світлини, клавіша Esc закриває.',
			en: 'Open “About” and press any gallery photo. A large image must open with a rail of square previews on the left, the current one highlighted; the mouse wheel pages through the photos and Esc closes it.'
		},
		steps: {
			uk: [
				'Перейдіть на сторінку «Про школу» (/about/) й прокрутіть до галереї світлин.',
				'Натисніть будь-яке фото, прокрутіть колесом миші та закрийте перегляд клавішею Esc.'
			],
			en: [
				'Open «About» (/about/) and scroll down to the photo gallery.',
				'Click any photo, scroll with the mouse wheel, and press Esc to close.'
			]
		},
		coverage: 'manual',
		testid: 'about-gallery-list'
	}
];

export const CONTENT_CHECKS: readonly BetaCheck[] = [
	{
		id: 'content_1',
		category: { uk: 'Новини', en: 'News' },
		text: {
			uk: 'Відкрийте «Новини». Спершу мусять з’явитися сірі заготовки карток, а за ними — самі новини з датами. Напис «Завантаження…» назавжди лишитися НЕ мусить.',
			en: 'Open “News”. Grey card placeholders must appear first, then the news items themselves with dates. A “Loading…” caption must NOT stay forever.'
		},
		coverage: 'manual',
		negative: true
	},
	{
		id: 'content_2',
		category: { uk: 'Новини', en: 'News' },
		text: {
			uk: 'Відкрийте новину зі списку, а потім поверніться кнопкою «назад» браузера. Список мусить лишитися на тому самому місці, а не поїхати на початок.',
			en: 'Open a news item from the list, then use the browser’s back button. The list must stay where it was instead of jumping to the top.'
		},
		coverage: 'manual'
	},
	{
		id: 'content_3',
		category: { uk: 'Мова', en: 'Language' },
		text: {
			uk: 'Перемкніть мову на англійську, стоячи на сторінці новини. Сторінка мусить лишитися тією самою новиною, а не повернути вас у список.',
			en: 'Switch the language to English while on a news item page. The page must stay on the same news item instead of returning you to the list.'
		},
		coverage: 'testable'
	},
	{
		id: 'content_4',
		category: { uk: 'Гарячі новини', en: 'Hot news' },
		text: {
			uk: 'Якщо під шапкою є смужка з гарячою новиною — закрийте її й оновіть сторінку. Та сама смужка з’явитися вдруге НЕ мусить.',
			en: 'If there is a hot-news strip under the header, close it and reload the page. The same strip must NOT come back.'
		},
		coverage: 'testable',
		negative: true
	},
	{
		id: 'content_6',
		category: { uk: 'Новини', en: 'News' },
		text: {
			uk: 'Відкрийте новину «Ювілейний 30-й сезон і вісімнадцять наших студентів» і натисніть будь-який знімок — має відкритися велике фото зі стрілками. Далі надішліть посилання на новину собі в Telegram: у прев’ю мусить бути назва саме цієї новини, а не «Одеська театральна школа».',
			en: 'Open the story “30th season and eighteen students” and click any photo — a large image with arrows must open. Then send the story link to yourself in Telegram: the preview must show this story’s own title, not “Odesa Theatre School”.'
		},
		steps: {
			uk: [
				'На сторінці «Новини» відкрийте публікацію «Ювілейний 30-й сезон і вісімнадцять наших студентів».',
				'Натисніть перше фото в матеріалі та перевірте перегляд зі стрілками.',
				'Скопіюйте адресу сторінки й надішліть собі в Telegram для перевірки заголовка в прев’ю.'
			],
			en: [
				'Open the «30th season and eighteen students» story under News.',
				'Click the first photo and verify the fullscreen viewer with navigation arrows.',
				'Share the URL in Telegram and confirm the link preview shows the article’s own title.'
			]
		},
		coverage: 'manual',
		testid: 'article-gallery-img-0'
	},
	{
		id: 'content_7',
		category: { uk: 'Люди в тексті', en: 'People in the text' },
		text: {
			uk: 'Відкрийте новину, де згадані наші випускники чи викладачі. Перед кожним таким іменем мусить стояти кружечок: знімок, а в кого його ще немає — перша літера імені. Ім’я з кружечком НЕ мусить розриватися на два рядки.',
			en: 'Open a story that mentions our graduates or teachers. Every such name must be preceded by a circle: a photograph, or the first letter for those who have none yet. A name with its circle must NOT break across two lines.'
		},
		coverage: 'manual',
		negative: true
	},
	{
		id: 'content_8',
		category: { uk: 'Люди в тексті', en: 'People in the text' },
		text: {
			uk: 'На комп’ютері наведіть курсор на таке ім’я. Поруч мусить з’явитися невелика картка: обличчя, ім’я, рік випуску, майстри курсу школи, а нижче — заклад освіти й окремо його майстер курсу.',
			en: 'On a desktop, hover such a name. A small card must appear next to it: the face, the name, the graduation year, the school course masters, and below them the place of study with its own course master.'
		},
		coverage: 'manual'
	}
];
