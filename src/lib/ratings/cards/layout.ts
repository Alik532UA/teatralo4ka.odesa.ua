import {
	CONVERSION_TABLES_V1,
	resolveFieldGrade,
	type FieldValue,
	type LessonsPerWeek,
	type Semester,
	type SlotState
} from '../core/index.ts';

export const CARD_WIDTH = 842;
export const CARD_HEIGHT = 596;
export const CARD_MARGIN_X = 57;
export const CARD_CONTENT_WIDTH = CARD_WIDTH - CARD_MARGIN_X * 2; // 728 pt

export interface CardSubjectRow {
	subjectKey: string;
	title: string;
	ctl1: number | null;
	s1: number | null;
	ctl2: number | null;
	s2: number | null;
	exam: number | null;
	year: number | null;
	note: string;
}

export interface CardDataInput {
	groupCode: string;
	departmentTitle: string;
	masterName: string;
	yearLabel: string; // "2026 / 2027"
	studentDisplayName: string; // "Прізвище Ім'я" або "Ім'я Прізвище"
	director: string;
	deputy: string;
	semester: Semester | 'year';
	rows: CardSubjectRow[];
}

export interface CardCellLike {
	subjectKey: string;
	title?: string;
	kind: 'subject' | 'slot';
	slot?: 'indSpeech' | 'elective';
	slotState?: SlotState;
	order: number;
	lessonsPerWeek: LessonsPerWeek;
	s1: {
		na: boolean;
		ctl?: FieldValue;
		result?: { state: 'num' | 'NA' | 'INCOMPLETE'; value?: number };
	} | null;
	s2: {
		na: boolean;
		ctl?: FieldValue;
		result?: { state: 'num' | 'NA' | 'INCOMPLETE'; value?: number };
	} | null;
	year?: { state: 'num' | 'NA' | 'INCOMPLETE'; value?: number } | null;
}

/**
 * Перетворює «Прізвище Ім'я» у «Ім'я ПРІЗВИЩЕ» для табеля (06 §1 п.3).
 */
export function formatCardPersonName(displayName: string): string {
	const parts = displayName.trim().split(/\s+/).filter(Boolean);
	if (parts.length < 2) return displayName.trim().toUpperCase();
	const [last, ...rest] = parts;
	return `${rest.join(' ')} ${last.toUpperCase()}`;
}

/** Видалення заборонених у Windows символів та крапки в кінці імені файлу (06 §4). */
export function sanitizeFileName(raw: string): string {
	return raw
		.replace(/[\\/:*?"<>|]+/g, ' ')
		.replace(/\s+/g, ' ')
		.replace(/[\s.]+$/, '')
		.trim();
}

export function cardPdfFileName(groupCode: string, displayName: string, isMusic = false): string {
	const base = isMusic ? displayName : `${groupCode} ${displayName}`;
	return `${sanitizeFileName(base)}.pdf`;
}

export function cardZipFileName(groupCode: string, semester: Semester | 'year'): string {
	const semLabel = semester === 1 ? 'І семестр' : semester === 2 ? 'ІІ семестр' : 'рік';
	return `${sanitizeFileName(`Табелі ${groupCode} ${semLabel}`)}.zip`;
}

export interface FitLineResult {
	text: string;
	fontSize: number;
	fits: boolean;
}

const GAP_CANDIDATES: ReadonlyArray<readonly [number, number]> = [
	[5, 3],
	[4, 2],
	[3, 2],
	[2, 1],
	[1, 1]
];

/**
 * Алгоритм «один рядок» для підзаголовка табеля (06 §3):
 * 1) зменшує пробіли (5+3 → 4+2 → 3+2 → 2+1 → 1+1);
 * 2) далі зменшує шрифт кроком 0.25 pt до мінімуму 11 pt;
 * 3) лишає запас ≥ 2 пробілів від краю.
 */
export function fitSingleLine(
	parts: readonly [string, string, string],
	measureWidth: (text: string, size: number) => number,
	maxWidth: number = CARD_CONTENT_WIDTH,
	startSize = 14,
	minSize = 11
): FitLineResult {
	const safety = measureWidth('  ', startSize);
	const available = maxWidth - safety;

	for (const [g1, g2] of GAP_CANDIDATES) {
		const text = `${parts[0]}${' '.repeat(g1)}${parts[1]}${' '.repeat(g2)}${parts[2]}`;
		if (measureWidth(text, startSize) <= available) {
			return { text, fontSize: startSize, fits: true };
		}
	}

	const tight = `${parts[0]} ${parts[1]} ${parts[2]}`;
	for (let size = startSize - 0.25; size >= minSize; size -= 0.25) {
		const pad = measureWidth('  ', size);
		if (measureWidth(tight, size) <= maxWidth - pad) {
			return { text: tight, fontSize: size, fits: true };
		}
	}
	return { text: tight, fontSize: minSize, fits: false };
}

/**
 * Формування рядків табеля (06 §2):
 * - Лише активні слоти (US-56).
 * - Предмети без числової підсумкової (`NA`, неповно) не переносяться, рядки зсуваються вгору.
 * - «Контрольний захід» показує ОЦІНКУ (не %), лише якщо є числове `ctl`.
 * - Максимум 12 рядків; інакше помилка.
 */
export function buildCardRows(
	cells: readonly CardCellLike[],
	subjectTitleOf: (key: string) => string,
	semester: Semester | 'year',
	includeNA = false
): CardSubjectRow[] {
	const sorted = [...cells]
		.filter((c) => c.kind === 'subject' || c.slotState === 'active')
		.sort((a, b) => {
			if (a.kind !== b.kind) return a.kind === 'subject' ? -1 : 1;
			if (a.kind === 'slot' && b.kind === 'slot' && a.slot !== b.slot) {
				return a.slot === 'indSpeech' ? -1 : 1;
			}
			return a.order - b.order;
		});

	const rows: CardSubjectRow[] = [];
	for (const c of sorted) {
		const s1Num = c.s1?.result?.state === 'num' ? (c.s1.result.value ?? null) : null;
		const s2Num = c.s2?.result?.state === 'num' ? (c.s2.result.value ?? null) : null;
		const yearNum = c.year?.state === 'num' ? (c.year.value ?? null) : null;

		const hasValue =
			semester === 1 ? s1Num !== null : semester === 2 ? s2Num !== null : s1Num !== null || s2Num !== null || yearNum !== null;

		if (!hasValue && !includeNA) continue;

		const ctl1 = c.s1?.na ? null : resolveFieldGrade('ctl', c.s1?.ctl, c.lessonsPerWeek, CONVERSION_TABLES_V1);
		const ctl2 = c.s2?.na ? null : resolveFieldGrade('ctl', c.s2?.ctl, c.lessonsPerWeek, CONVERSION_TABLES_V1);

		const title =
			c.kind === 'slot'
				? c.slot === 'indSpeech'
					? 'Сценічне мовлення (індивідуальне)'
					: 'Предмет за вибором'
				: subjectTitleOf(c.subjectKey);

		rows.push({
			subjectKey: c.subjectKey,
			title,
			ctl1,
			s1: s1Num,
			ctl2: semester === 1 ? null : ctl2,
			s2: semester === 1 ? null : s2Num,
			exam: null,
			year: semester === 'year' ? yearNum : null,
			note: ''
		});
	}

	if (rows.length > 12) {
		throw new Error(`У табелі ${rows.length} предметів (максимум 12 для однієї сторінки A4).`);
	}
	return rows;
}
