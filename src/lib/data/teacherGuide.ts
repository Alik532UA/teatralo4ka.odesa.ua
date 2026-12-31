/**
 * Дані покрокового опитувальника для викладачів («Оцінки й табелі»).
 *
 * Сторінка службова (`config/hiddenRoutes.ts`): адреса працює завжди, але поза
 * індексом, мапою сайту й меню; посилання на неї дають руками. Тут лише ДАНІ й
 * чисті функції — щоб тексти й посилання можна було оновити на новий рік, не
 * чіпаючи розмітки, а тести читали їх без браузера.
 *
 * ## Що міняти на новий навчальний рік
 *
 * Посилання на папку з таблицями та на тестові таблиці (вони створюються
 * скриптом `makeTestTables` у проєкті Apps Script школи), список відео й `shown`
 * у них. Тексти інструкцій і таблиці відсотків лежать окремо: див.
 * `teacherGuideInstructions.ts` і `teacherGuidePercent.ts` (вони дублюють
 * Google-документи школи, тож їх треба звіряти з ними).
 *
 * ## Чому форма вбудована, а не відкривається окремо
 *
 * Форма збирає ПЕРЕВІРЕНУ Google-пошту (на неї додається доступ до папки), тому
 * власна форма на сайті гірша: адресу довелося б вводити руками, а одна
 * помилка в ній означає, що доступ не дійде. Вбудована форма вимагає входу в
 * Google; у браузері без сторонніх cookie вхід у рамці не працює, тому поруч
 * завжди є кнопка «відкрити в новій вкладці».
 *
 * Тут лише посилання: ні паролів, ні ключів, ні списків викладачів. Чи відкриється
 * папка або таблиця, вирішують права доступу на Диску, які сайт не змінює.
 *
 * ## Чому посилань назовні так мало
 *
 * Частина викладачів не вміє повернутися з Google на сторінку, тому інструкції
 * на сайті, а з нього ведуть лише в таблиці (їх інакше не заповнити), на тестові
 * таблиці й у чат із Аліком. Відео й форма доступу показуються прямо на сторінці.
 */

export const TELEGRAM_URL = 'https://t.me/alik532';
export const TELEGRAM_HANDLE = '@alik532';

/** Форма заявки на доступ: пряме посилання й адреса для вбудовування в рамку. */
export const ACCESS_FORM_URL = 'https://forms.gle/Q5GN6MdxApcCHQaw5';
export const ACCESS_FORM_EMBED_URL =
	'https://docs.google.com/forms/d/e/1FAIpQLScCwyu1tuxrVmb_4VrZxy5KhSiLoqloAOTEw4hh4vHWDnz-1Q/viewform?embedded=true';

export interface GuideLink {
	id: string;
	label: string;
	url: string;
	hint: string;
}

/** Куди йти заповнювати: папка «Рейтингові оцінки груп» (у ній папки відділень). */
export const TABLES_FOLDER_LINK: GuideLink = {
	id: 'folder',
	label: 'Відкрити папку з таблицями',
	url: 'https://drive.google.com/drive/folders/13Oz_UsOjH8ng3FQ-yuYCdOG0qkXLpClj',
	hint: 'Рейтингові оцінки груп: далі папка вашого відділення'
};

/** Тестові таблиці з вигаданими учнями: можна писати що завгодно. */
export const TEST_LINKS: readonly GuideLink[] = [
	{
		id: 'test-behaviour',
		label: 'Тест: з поведінкою',
		url: 'https://docs.google.com/spreadsheets/d/1F2qoQYJN0sRrKej3L10velmT2dNltAhUAf729WMzxms/edit',
		hint: 'Для груп Е, 1ХК, 1Т'
	},
	{
		id: 'test-control',
		label: 'Тест: з контрольним заходом',
		url: 'https://docs.google.com/spreadsheets/d/1XFjtzUUtgJtEk5QaA852jnF1hRUyucRz4AedOlYQNoE/edit',
		hint: 'Для груп 2Т–7Т, 1РТ'
	}
];

export interface GuideVideo {
	/** Стабільний ключ для позначки «переглянув»; не змінювати між роками. */
	id: string;
	youtubeId: string;
	number: string;
	title: string;
	duration: string;
	/** Показувати в опитувальнику зараз. Вимкнене лишається в списку, щоб не губилося. */
	shown: boolean;
	/** Входить у «усі позначені», без чого кнопка «Продовжити» не вмикається. */
	required: boolean;
}

/**
 * Плейлист «Інструкція МТШ — Рейтингові оцінки груп та Табель» (записаний для
 * 2024/2025, таблиці з того часу не змінилися).
 *
 * 2026-2027, перший семестр: 05, 07 і 08 про табелі — табелі цього року готує
 * адміністратор, тож викладачам їх дивитися не треба; 06 — про другий семестр.
 */
export const VIDEOS: readonly GuideVideo[] = [
	{ id: 'v01', youtubeId: 'DJi11YaQ1XY', number: '01', title: 'Інструкція: рейтингові оцінки груп', duration: '6:55', shown: true, required: true },
	{ id: 'v02', youtubeId: 'UZBSjneGxzI', number: '02', title: 'Часті запитання', duration: '7:08', shown: true, required: true },
	{ id: 'v03', youtubeId: 'z_wZWKms00g', number: '03', title: 'Лайфхак: масштабування', duration: '1:29', shown: true, required: true },
	{ id: 'v04', youtubeId: '8z1pXOWW38s', number: '04', title: 'Лайфхак: як знайти індивідуальні заняття', duration: '0:44', shown: true, required: true },
	{ id: 'v05', youtubeId: 'kYl4GfSf7TY', number: '05', title: 'Табель (створює адміністратор)', duration: '3:58', shown: false, required: false },
	{ id: 'v06', youtubeId: '3CWj3KAQUN0', number: '06', title: 'Інструкція: другий семестр', duration: '2:39', shown: false, required: false },
	{ id: 'v07', youtubeId: 'PkKM3LAnr1I', number: '07', title: 'Табель, другий семестр', duration: '0:50', shown: false, required: false },
	{ id: 'v08', youtubeId: 'y9n37y06TpU', number: '08', title: 'Табель для спеціалістів, другий семестр', duration: '0:54', shown: false, required: false }
];

export const SHOWN_VIDEOS: readonly GuideVideo[] = VIDEOS.filter((v) => v.shown);
export const REQUIRED_VIDEO_IDS: readonly string[] = SHOWN_VIDEOS.filter((v) => v.required).map(
	(v) => v.id
);

/** «6:55» → 415. Незрозумілий запис дає 0, а не NaN, щоб сума лишалася числом. */
export function durationSeconds(duration: string): number {
	const match = /^(\d+):([0-5]\d)$/.exec(duration.trim());
	return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
}

/** Скільки хвилин забере перегляд усіх обов'язкових відео (для підпису «близько N хвилин»). */
export const REQUIRED_VIDEOS_MINUTES = Math.round(
	SHOWN_VIDEOS.filter((v) => v.required).reduce((sum, v) => sum + durationSeconds(v.duration), 0) /
		60
);

/** Нагадування «як заповнювати»: коротка витяжка з інструкції, по рядку на правило. */
export const REMINDERS: readonly string[] = [
	'Пишіть лише в зелені клітинки. Червоні, «Підсумкова» і сіра таблиця праворуч: формули, їх не чіпайте.',
	'«Відвідування», «контрольний захід», «робота на уроці»: лише відсотки.',
	'«Поведінка»: одразу оцінка від 0 до 12.',
	'Біля предмета перевірте «уроків на тиждень» (1, 2 або 3; уроки підряд в один день рахуються як один). Хибну цифру виправте у списку.',
	'Немає оцінки: лишіть клітинку порожньою.',
	'Помилилися: Ctrl+Z.'
];

export type GuideRole = 'master' | 'teacher';

export interface GuideDuty {
	id: string;
	text: string;
}

/** Що викладач підтверджує галочками перед кнопкою «Я все заповнив(ла)». */
export const DUTIES: Record<GuideRole, readonly GuideDuty[]> = {
	teacher: [
		{ id: 't-group', text: 'Групові предмети: усі учні заповнені' },
		{ id: 't-individual', text: 'Індивідуальні (сценмова, предмет за вибором, фах): заповнені, де є' }
	],
	master: [
		{ id: 'm-group', text: 'Мої групові предмети в усіх моїх групах заповнені' },
		{ id: 'm-speech', text: 'Індивідуальна сценмова: заповнена, де є' },
		{ id: 'm-choice', text: 'Предмет за вибором: заповнений, де є' }
	]
};

export const MIN_NAME_LENGTH = 2;

export interface ReadyMessageInput {
	surname: string;
	groups: string;
	role: GuideRole;
}

/** Зайві пробіли й переноси: поле вставлене з Telegram чи документа часто їх має. */
export function tidy(value: string): string {
	return value.replace(/\s+/g, ' ').trim();
}

/** Чи вистачає даних, щоб скласти повідомлення (інакше в ньому лишилися б порожні місця). */
export function isReadyInputComplete(input: ReadyMessageInput): boolean {
	return tidy(input.surname).length >= MIN_NAME_LENGTH && tidy(input.groups).length >= 2;
}

/**
 * Повідомлення адміністратору в Telegram. Слово «все» стоїть на видноті й
 * ПОВТОРЮЄТЬСЯ в першому ж реченні: за ним Алік шукає, хто закінчив, тож
 * повідомлення без нього вважається незавершеним.
 */
export function buildReadyMessage(input: ReadyMessageInput): string {
	const surname = tidy(input.surname);
	const groups = tidy(input.groups);
	if (input.role === 'master') {
		return `${surname}, майстер курсу: все. Усі таблиці заповнені, таблицю перевірено, можна робити табелі (групи: ${groups}).`;
	}
	return `${surname}: все. Усі мої предмети заповнені (групи: ${groups}).`;
}

/** Кроки для розкривного «Як написати Аліку в особисті». */
export const TELEGRAM_HOWTO: readonly string[] = [
	'Встановіть Telegram (telegram.org) і увійдіть у свій акаунт.',
	`Натисніть «Відкрити чат у Telegram» або знайдіть ${TELEGRAM_HANDLE} у пошуку.`,
	'Вставте текст (Ctrl+V; на телефоні: довге натискання, «Вставити») і надішліть.',
	'Пишіть в особисті, а не в загальну групу: там повідомлення губиться.'
];
