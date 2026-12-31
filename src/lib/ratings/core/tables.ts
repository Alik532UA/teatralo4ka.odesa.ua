import type { ConversionTables, LessonsPerWeek, SubjectKind } from './types.ts';

/** Версія алгоритму обчислення підсумкової. */
export const CALC_VERSION = 1;

/** Типовий поріг неатестації (02 §6.2). */
export const DEFAULT_NA_THRESHOLD = 4;

/**
 * Таблиці перетворення v1 — точний відповідник docs/rating-system/02-domain-and-calculation.md §3–4.
 *
 * Виправлення 2026-12-31 (D-12): при 3 уроках на тиждень 16 пропущених = 20% (оцінка 3), не 25%.
 * Нульовий відсоток (0%) обробляється окремо як оцінка 0 (02 §6.3).
 */
export const CONVERSION_TABLES_V1: ConversionTables = {
	version: 'v1',
	percentGrade: [
		{ from: 1, to: 8, grade: 1 },
		{ from: 9, to: 19, grade: 2 },
		{ from: 20, to: 31, grade: 3 },
		{ from: 32, to: 42, grade: 4 },
		{ from: 43, to: 53, grade: 5 },
		{ from: 54, to: 64, grade: 6 },
		{ from: 65, to: 73, grade: 7 },
		{ from: 74, to: 79, grade: 8 },
		{ from: 80, to: 86, grade: 9 },
		{ from: 87, to: 92, grade: 10 },
		{ from: 93, to: 97, grade: 11 },
		{ from: 98, to: 100, grade: 12 }
	],
	attendance: {
		1: [
			{ missed: 0, percent: 100, grade: 12 },
			{ missed: 1, percent: 91, grade: 11 },
			{ missed: 2, percent: 82, grade: 10 },
			{ missed: 3, percent: 73, grade: 9 },
			{ missed: 4, percent: 64, grade: 8 },
			{ missed: 5, percent: 55, grade: 7 },
			{ missed: 6, percent: 46, grade: 6 },
			{ missed: 7, percent: 37, grade: 5 },
			{ missed: 8, percent: 28, grade: 4 },
			{ missed: 9, percent: 19, grade: 3 },
			{ missed: 10, percent: 10, grade: 2 },
			{ missed: 11, percent: 1, grade: 1 }
		],
		2: [
			{ missed: 0, percent: 100, grade: 12 },
			{ missed: 1, percent: 94, grade: 11 },
			{ missed: 2, percent: 88, grade: 10 },
			{ missed: 3, percent: 82, grade: 10 },
			{ missed: 4, percent: 76, grade: 9 },
			{ missed: 5, percent: 70, grade: 8 },
			{ missed: 6, percent: 64, grade: 8 },
			{ missed: 7, percent: 58, grade: 7 },
			{ missed: 8, percent: 52, grade: 6 },
			{ missed: 9, percent: 46, grade: 6 },
			{ missed: 10, percent: 40, grade: 5 },
			{ missed: 11, percent: 34, grade: 4 },
			{ missed: 12, percent: 28, grade: 4 },
			{ missed: 13, percent: 22, grade: 3 },
			{ missed: 14, percent: 16, grade: 2 },
			{ missed: 15, percent: 10, grade: 2 },
			{ missed: 16, percent: 4, grade: 1 }
		],
		3: [
			{ missed: 0, percent: 100, grade: 12 },
			{ missed: 1, percent: 95, grade: 11 },
			{ missed: 2, percent: 90, grade: 11 },
			{ missed: 3, percent: 85, grade: 10 },
			{ missed: 4, percent: 80, grade: 10 },
			{ missed: 5, percent: 75, grade: 9 },
			{ missed: 6, percent: 70, grade: 8 },
			{ missed: 7, percent: 65, grade: 8 },
			{ missed: 8, percent: 60, grade: 7 },
			{ missed: 9, percent: 55, grade: 7 },
			{ missed: 10, percent: 50, grade: 6 },
			{ missed: 11, percent: 45, grade: 6 },
			{ missed: 12, percent: 40, grade: 5 },
			{ missed: 13, percent: 35, grade: 5 },
			{ missed: 14, percent: 30, grade: 4 },
			{ missed: 15, percent: 25, grade: 3 },
			{ missed: 16, percent: 20, grade: 3 },
			{ missed: 17, percent: 15, grade: 2 },
			{ missed: 18, percent: 10, grade: 1 }
		]
	}
};

export const LESSONS_PER_WEEK_OPTIONS: readonly LessonsPerWeek[] = [1, 2, 3];

export interface SubjectCatalogEntry {
	readonly key: string;
	readonly title: string;
	readonly short: string;
	readonly cardTitle: string;
	readonly kind: SubjectKind;
	readonly order: number;
}

/** Базовий каталог предметів ОТШ (02 §1.2). */
export const SUBJECT_CATALOG: readonly SubjectCatalogEntry[] = [
	{ key: 'acting', title: 'Акторська майстерність', short: 'Акторська', cardTitle: 'Акторська майстерність', kind: 'group', order: 10 },
	{ key: 'stageSpeech', title: 'Сценічне мовлення', short: 'Сц. мова', cardTitle: 'Сценічне мовлення', kind: 'group', order: 20 },
	{ key: 'stageMove', title: 'Сценічний рух', short: 'Сц. рух', cardTitle: 'Сценічний рух', kind: 'group', order: 30 },
	{ key: 'dance', title: 'Танець', short: 'Танець', cardTitle: 'Танець', kind: 'group', order: 40 },
	{ key: 'vocal', title: 'Вокал', short: 'Вокал', cardTitle: 'Вокал', kind: 'group', order: 50 },
	{ key: 'choir', title: 'Хор', short: 'Хор', cardTitle: 'Хор', kind: 'group', order: 60 },
	{ key: 'solfeggio', title: 'Сольфеджіо', short: 'Сольф.', cardTitle: 'Сольфеджіо', kind: 'group', order: 70 },
	{ key: 'musicGrammar', title: 'Музична грамота', short: 'Муз. гр.', cardTitle: 'Музична грамота', kind: 'group', order: 80 },
	{ key: 'musicLit', title: 'Музична література', short: 'Муз. літ.', cardTitle: 'Музична література', kind: 'group', order: 90 },
	{ key: 'theatreHistory', title: 'Історія театру', short: 'Іст. теат.', cardTitle: 'Історія театру', kind: 'group', order: 100 },
	{ key: 'audioTheatre', title: 'Аудіотеатр', short: 'Аудіо', cardTitle: 'Аудіотеатр', kind: 'group', order: 110 },
	{ key: 'fairyTale', title: 'Казкотерапія', short: 'Казка', cardTitle: 'Казкотерапія', kind: 'group', order: 120 },
	{ key: 'rites', title: 'Обряди', short: 'Обряди', cardTitle: 'Обряди', kind: 'group', order: 130 },
	{ key: 'art', title: 'Образотворче мистецтво', short: 'ОМ', cardTitle: 'Образотворче мистецтво', kind: 'group', order: 140 },
	{ key: 'noiseOrch', title: 'Шумовий оркестр', short: 'Шум. орк.', cardTitle: 'Шумовий оркестр', kind: 'group', order: 150 },
	{ key: 'makeup', title: 'Грим', short: 'Грим', cardTitle: 'Грим', kind: 'group', order: 160 },
	{ key: 'indSpeech', title: 'Сценічне мовлення (індивідуальне)', short: 'Інд. мова', cardTitle: 'Сценічне мовлення (індивідуальне)', kind: 'slotIndSpeech', order: 200 },
	{ key: 'elective', title: 'Предмет за вибором', short: 'За вибором', cardTitle: 'Предмет за вибором', kind: 'slotElective', order: 210 }
];
