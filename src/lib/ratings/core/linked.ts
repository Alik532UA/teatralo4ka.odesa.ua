import {
	approxMissedForPercent,
	gradeToMissedRange,
	gradeToPercentRangeAtt,
	missedToPercent,
	percentToGradeAtt
} from './attendance.ts';
import { gradeToPercentRange, percentToGrade } from './convert.ts';
import { CONVERSION_TABLES_V1 } from './tables.ts';
import type { ConversionTables, FieldComputed, FieldKey, FieldValue, LessonsPerWeek } from './types.ts';

/**
 * Обчислення всіх зв'язаних подань одного поля для UI (US-10…US-16).
 */
export function computeFieldView(
	field: FieldKey,
	value: FieldValue | undefined,
	lpw: LessonsPerWeek,
	tables: ConversionTables = CONVERSION_TABLES_V1
): FieldComputed {
	if (!value || value.kind === 'empty') {
		return { grade: null };
	}

	if (field === 'beh') {
		return { grade: value.src === 'grade' && typeof value.grade === 'number' ? value.grade : null };
	}

	if (field === 'att') {
		if (value.src === 'missed' && typeof value.missed === 'number') {
			const pct = missedToPercent(value.missed, lpw, tables);
			const grade = percentToGradeAtt(pct, lpw, tables);
			return { grade, percent: pct, missed: value.missed, missedApprox: false };
		}
		if (value.src === 'percent' && typeof value.percent === 'number') {
			const grade = percentToGradeAtt(value.percent, lpw, tables);
			const approx = approxMissedForPercent(value.percent, lpw, tables);
			return { grade, percent: value.percent, missed: approx.missed, missedApprox: !approx.exact };
		}
		if (value.src === 'grade' && typeof value.grade === 'number') {
			const range = gradeToPercentRangeAtt(value.grade, lpw, tables);
			const mRange = gradeToMissedRange(value.grade, lpw, tables);
			return {
				grade: value.grade,
				percentRange: range,
				missed: mRange ? mRange[0] : undefined,
				missedRange: mRange ?? undefined,
				missedApprox: false
			};
		}
		return { grade: null };
	}

	// ctl і work: таблиця співвідношення % ↔ оцінка
	if (value.src === 'percent' && typeof value.percent === 'number') {
		return { grade: percentToGrade(value.percent, tables), percent: value.percent };
	}
	if (value.src === 'grade' && typeof value.grade === 'number') {
		return { grade: value.grade, percentRange: gradeToPercentRange(value.grade, tables) };
	}
	return { grade: null };
}

export function fieldFromMissed(missed: number): FieldValue {
	return { kind: 'num', src: 'missed', missed: Math.max(0, Math.trunc(missed)) };
}

export function fieldFromPercent(percent: number): FieldValue {
	return { kind: 'num', src: 'percent', percent: Math.min(100, Math.max(0, Math.trunc(percent))) };
}

export function fieldFromGrade(grade: number): FieldValue {
	return { kind: 'num', src: 'grade', grade: Math.min(12, Math.max(0, Math.trunc(grade))) };
}

export const EMPTY_FIELD: FieldValue = { kind: 'empty' };
