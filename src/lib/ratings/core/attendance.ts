import { CONVERSION_TABLES_V1 } from './tables.ts';
import type { AttendanceRow, ConversionTables, LessonsPerWeek } from './types.ts';

/**
 * Перетворення для поля «Відвідування» (`att`) за кількістю уроків на тиждень (02 §4).
 *
 * НЕ плутати з `percentToGrade` у `./convert.ts`: значення оцінок для того самого відсотка різні.
 */
function sortedRows(
	lpw: LessonsPerWeek,
	tables: ConversionTables = CONVERSION_TABLES_V1
): readonly AttendanceRow[] {
	return [...tables.attendance[lpw]].sort((a, b) => a.missed - b.missed);
}

/** Пропущені уроки → відсоток відвідування (понад таблицю → 0%, OQ-06). */
export function missedToPercent(
	missed: number,
	lpw: LessonsPerWeek,
	tables: ConversionTables = CONVERSION_TABLES_V1
): number {
	if (!Number.isInteger(missed) || missed < 0) {
		throw new RangeError(`missedToPercent: очікувалося ціле ≥ 0, отримано ${missed}`);
	}
	const row = sortedRows(lpw, tables).find((r) => r.missed === missed);
	return row ? row.percent : 0;
}

/**
 * Відсоток відвідування → оцінка за драбинкою таблиці (02 §4.2):
 * - 0 % → 0;
 * - інакше найбільший табличний % ≤ percent;
 * - якщо percent менший за найменший табличний % — оцінка найнижчого рядка (1).
 */
export function percentToGradeAtt(
	percent: number,
	lpw: LessonsPerWeek,
	tables: ConversionTables = CONVERSION_TABLES_V1
): number {
	if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
		throw new RangeError(`percentToGradeAtt: очікувалося ціле 0..100, отримано ${percent}`);
	}
	if (percent === 0) return 0;
	const rows = sortedRows(lpw, tables);
	let best: AttendanceRow | null = null;
	for (const row of rows) {
		if (row.percent <= percent && (!best || row.percent > best.percent)) {
			best = row;
		}
	}
	return best ? best.grade : (rows.at(-1)?.grade ?? 1);
}

/** Діапазон відсотків [lo, hi] для оцінки відвідування `0..12`. */
export function gradeToPercentRangeAtt(
	grade: number,
	lpw: LessonsPerWeek,
	tables: ConversionTables = CONVERSION_TABLES_V1
): readonly [number, number] {
	if (!Number.isInteger(grade) || grade < 0 || grade > 12) {
		throw new RangeError(`gradeToPercentRangeAtt: очікувалося ціле 0..12, отримано ${grade}`);
	}
	if (grade === 0) return [0, 0];
	let lo = -1;
	let hi = -1;
	for (let p = 1; p <= 100; p += 1) {
		if (percentToGradeAtt(p, lpw, tables) === grade) {
			if (lo === -1) lo = p;
			hi = p;
		}
	}
	if (lo === -1) {
		throw new RangeError(`gradeToPercentRangeAtt: оцінка ${grade} не досягається при ${lpw} ур./тиж.`);
	}
	return [lo, hi];
}

/** Діапазон пропущених уроків [minMissed, maxMissed] для оцінки відвідування. */
export function gradeToMissedRange(
	grade: number,
	lpw: LessonsPerWeek,
	tables: ConversionTables = CONVERSION_TABLES_V1
): readonly [number, number] | null {
	if (!Number.isInteger(grade) || grade < 0 || grade > 12) {
		throw new RangeError(`gradeToMissedRange: очікувалося ціле 0..12, отримано ${grade}`);
	}
	if (grade === 0) return null;
	const matching = sortedRows(lpw, tables)
		.filter((r) => r.grade === grade)
		.map((r) => r.missed);
	if (matching.length === 0) return null;
	return [Math.min(...matching), Math.max(...matching)];
}

/** Найближчий рядок таблиці знизу для довільного відсотка (US-14). */
export function approxMissedForPercent(
	percent: number,
	lpw: LessonsPerWeek,
	tables: ConversionTables = CONVERSION_TABLES_V1
): { missed: number; exact: boolean } {
	const rows = sortedRows(lpw, tables);
	const exact = rows.find((r) => r.percent === percent);
	if (exact) return { missed: exact.missed, exact: true };
	if (percent === 0) return { missed: (rows.at(-1)?.missed ?? 0) + 1, exact: false };
	const lower = rows.find((r) => r.percent <= percent);
	if (lower) return { missed: lower.missed, exact: false };
	return { missed: rows.at(-1)?.missed ?? 0, exact: false };
}

/** Значення відсотка для магніту повзунка відвідування. */
export function attendancePercentStops(
	lpw: LessonsPerWeek,
	tables: ConversionTables = CONVERSION_TABLES_V1
): readonly number[] {
	return [...sortedRows(lpw, tables).map((r) => r.percent), 0];
}
