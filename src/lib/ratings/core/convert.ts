import { CONVERSION_TABLES_V1 } from './tables.ts';
import type { ConversionTables } from './types.ts';

/**
 * Перетворення «відсоток ↔ оцінка» для полів `ctl` і `work` (02 §3).
 *
 * НЕ використовувати для відвідування (`att`): для нього діють інші таблиці в `./attendance.ts`.
 */
export function percentToGrade(
	percent: number,
	tables: ConversionTables = CONVERSION_TABLES_V1
): number {
	if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
		throw new RangeError(`percentToGrade: очікувалося ціле 0..100, отримано ${percent}`);
	}
	if (percent === 0) return 0;
	const row = tables.percentGrade.find((r) => percent >= r.from && percent <= r.to);
	if (!row) {
		throw new RangeError(`percentToGrade: таблиця ${tables.version} не покриває ${percent}%`);
	}
	return row.grade;
}

/** Зворотне перетворення оцінки `0..12` у діапазон відсотків для `ctl` і `work`. */
export function gradeToPercentRange(
	grade: number,
	tables: ConversionTables = CONVERSION_TABLES_V1
): readonly [number, number] {
	if (!Number.isInteger(grade) || grade < 0 || grade > 12) {
		throw new RangeError(`gradeToPercentRange: очікувалося ціле 0..12, отримано ${grade}`);
	}
	if (grade === 0) return [0, 0];
	const row = tables.percentGrade.find((r) => r.grade === grade);
	if (!row) {
		throw new RangeError(`gradeToPercentRange: таблиця ${tables.version} не має оцінки ${grade}`);
	}
	return [row.from, row.to];
}
