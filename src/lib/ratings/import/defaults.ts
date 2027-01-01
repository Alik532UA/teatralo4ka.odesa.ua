/**
 * Початкові дані нової бази: навчальний рік, довідник предметів, налаштування.
 * Без них адмінка порожня, а інтерфейсу для їх створення немає — тож імпорт
 * створює їх сам, коли бракує, і НІКОЛИ не перезаписує наявні.
 */

export type SubjectKindName = 'group' | 'slotIndSpeech' | 'slotElective';

export interface CatalogSubject {
	key: string;
	title: string;
	short: string;
	kind: SubjectKindName;
	order: number;
	/** Інші написання (як на сайті чи в таблицях), у нижньому регістрі. */
	aliases?: string[];
}

export const SUBJECT_CATALOG: readonly CatalogSubject[] = [
	{ key: 'acting', title: 'Акторська майстерність', short: 'Акторська', kind: 'group', order: 10 },
	{ key: 'stageSpeech', title: 'Сценічне мовлення', short: 'Сц. мова', kind: 'group', order: 20, aliases: ['сценічна мова'] },
	{ key: 'dance', title: 'Танець', short: 'Танець', kind: 'group', order: 30, aliases: ['хореографія'] },
	{ key: 'vocal', title: 'Вокал', short: 'Вокал', kind: 'group', order: 40 },
	{ key: 'fairyTale', title: 'Казкотерапія', short: 'Казка', kind: 'group', order: 50 },
	{ key: 'rites', title: 'Обряди України', short: 'Обряди', kind: 'group', order: 60, aliases: ['обряди'] },
	{ key: 'audioTheatre', title: 'Аудіотеатр', short: 'Аудіотеатр', kind: 'group', order: 70 },
	{ key: 'theatreHistory', title: 'Історія театру', short: 'Іст. театру', kind: 'group', order: 80 },
	{ key: 'theatreEthics', title: 'Театроетика', short: 'Театроетика', kind: 'group', order: 90 },
	{ key: 'makeup', title: 'Грим', short: 'Грим', kind: 'group', order: 100 },
	{ key: 'stageMovement', title: 'Сценічний рух', short: 'Сц. рух', kind: 'group', order: 110 },
	{ key: 'noiseOrchestra', title: 'Шумовий оркестр', short: 'Шумовий орк.', kind: 'group', order: 120 },
	{ key: 'choir', title: 'Хор', short: 'Хор', kind: 'group', order: 130 },
	{ key: 'musicLiteracy', title: 'Музична грамота', short: 'Муз. грамота', kind: 'group', order: 140, aliases: ['муз. грамота'] },
	{ key: 'solfeggio', title: 'Сольфеджіо', short: 'Сольфеджіо', kind: 'group', order: 150 },
	{ key: 'musicLiterature', title: 'Музична література', short: 'Муз. літ.', kind: 'group', order: 160, aliases: ['муз. літ.'] },
	{ key: 'musicTheory', title: 'Теорія музики', short: 'Теорія', kind: 'group', order: 165 },
	{ key: 'piano', title: 'Фортепіано (фах)', short: 'Фортепіано', kind: 'group', order: 170, aliases: ['фортепіано'] },
	{ key: 'guitar', title: 'Гітара (фах)', short: 'Гітара', kind: 'group', order: 175, aliases: ['гітара'] },
	{ key: 'soloSinging', title: 'Сольний спів (фах)', short: 'Сольний спів', kind: 'group', order: 180, aliases: ['сольний спів'] },
	{ key: 'instrument', title: 'Інструмент', short: 'Інструмент', kind: 'group', order: 185 },
	{ key: 'artHistory', title: 'Історія мистецтв', short: 'Іст. мистецтв', kind: 'group', order: 190 },
	{ key: 'fineArt', title: 'Образотворче мистецтво', short: 'Образотв.', kind: 'group', order: 192 },
	{ key: 'drawing', title: 'Рисунок', short: 'Рисунок', kind: 'group', order: 194 },
	{
		key: 'indSpeech',
		title: 'Сценічне мовлення (індивідуальне)',
		short: 'Інд. мова',
		kind: 'slotIndSpeech',
		order: 200,
		aliases: ['індивідуальна сценічна мова', 'індивідуальне сценічне мовлення']
	},
	{ key: 'elective', title: 'Предмет за вибором', short: 'За вибором', kind: 'slotElective', order: 210 }
];

/** Дати семестрів — із календаря школи (`data/academicYears.ts`); за збігом стежить тест. */
export const DEFAULT_SEMESTERS: Record<string, Record<'1' | '2', { start: string; end: string }>> = {
	'2026-2027': {
		'1': { start: '2026-09-01', end: '2026-12-24' },
		'2': { start: '2027-01-11', end: '2027-05-30' }
	}
};

export const DEFAULT_CARDS_SETTINGS = {
	director: 'Олена ТКАЧ',
	deputy: 'Оксана ПАНЧЕНКО',
	includeNA: false,
	departments: {
		E: 'Відділення естетичного виховання',
		T: 'Театральне відділення',
		MT: 'Відділення музичного театру',
		M: 'Інструментальне відділення',
		ART: 'Художнє відділення'
	}
};

export const DEFAULT_UI_SETTINGS = { otherSubjects: 'hidden', supportUrl: 'https://t.me/alik532' };
