import { describe, expect, it } from 'vitest';
import {
	ONE_LESSON_WEEK_TABLE,
	PERCENTAGE_GRADE_TABLE,
	THREE_LESSONS_WEEK_TABLE,
	TWO_LESSONS_WEEK_TABLE
} from '../../data/gradingTables.ts';
import { LESSONS_PER_WEEK, PERCENT_GRADE_ROWS, missedRows } from '../../data/teacherGuidePercent.ts';
import { CONVERSION_TABLES_V1 } from './tables.ts';

/**
 * Звірка таблиць ядра рейтингів із таблицями сторінки «Календар» і підказки для викладачів.
 *
 * Названі навмисні відмінності (рішення 2026-12-31, 02 §3–4, D-20):
 * - У новій системі `0%` → оцінка `0` (у сайтових таблицях рядок 1 починається з `0% - 8%`).
 * - У новій системі додано рядок `0` пропущених (100% / 12) та крайні рядки «хвоста»
 *   (11 при 1/тиж., 16 при 2/тиж., 18 при 3/тиж.).
 */
describe('rating core tables parity with site tables', () => {
	it('percentGrade matches PERCENT_GRADE_ROWS and PERCENTAGE_GRADE_TABLE (grades 2..12 exact, grade 1 ends at 8%)', () => {
		expect(CONVERSION_TABLES_V1.percentGrade).toHaveLength(12);
		expect(PERCENT_GRADE_ROWS).toHaveLength(12);
		expect(PERCENTAGE_GRADE_TABLE).toHaveLength(12);

		for (let i = 0; i < 12; i += 1) {
			const core = CONVERSION_TABLES_V1.percentGrade[i];
			const guide = PERCENT_GRADE_ROWS[i];
			expect(core.grade).toBe(guide.grade);
			expect(core.to).toBe(guide.to);
			if (core.grade === 1) {
				expect(core.from).toBe(1);
				expect(guide.from).toBe(0);
			} else {
				expect(core.from).toBe(guide.from);
			}
			const expectedRange =
				core.grade === 1 ? '0% - 8%' : `${core.from}% - ${core.to}%`;
			expect(PERCENTAGE_GRADE_TABLE[i].percentageRange).toBe(expectedRange);
			expect(PERCENTAGE_GRADE_TABLE[i].grade).toBe(core.grade);
		}
	});

	it('attendance tables match calendar and teacherGuidePercent on every shared missed-lesson row', () => {
		const siteTables = {
			1: ONE_LESSON_WEEK_TABLE,
			2: TWO_LESSONS_WEEK_TABLE,
			3: THREE_LESSONS_WEEK_TABLE
		} as const;

		for (const lpw of LESSONS_PER_WEEK) {
			const coreRows = CONVERSION_TABLES_V1.attendance[lpw];
			expect(coreRows[0]).toEqual({ missed: 0, percent: 100, grade: 12 });

			const guide = missedRows(lpw);
			const calendar = siteTables[lpw];

			for (let i = 0; i < guide.length; i += 1) {
				const core = coreRows.find((r) => r.missed === guide[i].missed);
				expect(core, `lpw=${lpw}, missed=${guide[i].missed}`).toEqual({
					missed: guide[i].missed,
					percent: guide[i].percent,
					grade: guide[i].grade
				});
				expect(calendar[i]).toEqual({
					missedLessons: core?.missed,
					percentage: core?.percent,
					grade: core?.grade
				});
			}
		}
	});
});
