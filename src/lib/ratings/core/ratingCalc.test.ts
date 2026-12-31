import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
	CONVERSION_TABLES_V1,
	DEFAULT_NA_THRESHOLD,
	EMPTY_FIELD,
	approxMissedForPercent,
	columnsFor,
	computeFieldView,
	computeResult,
	computeStudentReadiness,
	computeYear,
	explainResult,
	fieldFromGrade,
	fieldFromMissed,
	fieldFromPercent,
	gradeToMissedRange,
	gradeToPercentRange,
	gradeToPercentRangeAtt,
	missedToPercent,
	percentToGrade,
	percentToGradeAtt,
	roundHalfUpDiv,
	type LessonsPerWeek
} from './index.ts';

describe('rating core: columnsFor (02 §1.1)', () => {
	it.each([
		[{ groupKind: 'E', subjectKind: 'group', subjectKey: 'dance', semester: 1 }, ['att', 'beh', 'work']],
		[{ groupKind: 'E', subjectKind: 'group', subjectKey: 'acting', semester: 1 }, ['att', 'beh', 'work']],
		[{ groupKind: 'E', subjectKind: 'group', subjectKey: 'acting', semester: 2 }, ['att', 'beh', 'ctl', 'work']],
		[{ groupKind: 'E', subjectKind: 'slotIndSpeech', subjectKey: 'indSpeech', semester: 1 }, ['att', 'ctl', 'work']],
		[{ groupKind: 'E', subjectKind: 'slotElective', subjectKey: 'elective', semester: 2 }, ['att', 'ctl', 'work']],
		[{ groupKind: 'T', subjectKind: 'group', subjectKey: 'acting', semester: 1 }, ['att', 'ctl', 'work']],
		[{ groupKind: 'T', subjectKind: 'group', subjectKey: 'acting', semester: 2 }, ['att', 'ctl', 'work']],
		[{ groupKind: 'T', subjectKind: 'slotIndSpeech', subjectKey: 'indSpeech', semester: 1 }, ['att', 'ctl', 'work']],
		[{ groupKind: 'T', subjectKind: 'slotElective', subjectKey: 'elective', semester: 2 }, ['att', 'ctl', 'work']]
	] as const)('%o → %o', (input, expected) => {
		expect(columnsFor(input)).toEqual(expected);
	});
});

describe('rating core: percentToGrade boundaries (02 §3, §9.1)', () => {
	it.each([
		[0, 0],
		[1, 1],
		[8, 1],
		[9, 2],
		[19, 2],
		[20, 3],
		[31, 3],
		[32, 4],
		[42, 4],
		[43, 5],
		[53, 5],
		[54, 6],
		[64, 6],
		[65, 7],
		[73, 7],
		[74, 8],
		[79, 8],
		[80, 9],
		[86, 9],
		[87, 10],
		[92, 10],
		[93, 11],
		[97, 11],
		[98, 12],
		[100, 12]
	] as const)('%i%% → оцінка %i', (percent, grade) => {
		expect(percentToGrade(percent)).toBe(grade);
	});

	it('rejects out-of-range or non-integer percentages', () => {
		expect(() => percentToGrade(-1)).toThrow(RangeError);
		expect(() => percentToGrade(101)).toThrow(RangeError);
		expect(() => percentToGrade(50.5)).toThrow(RangeError);
	});

	it('gradeToPercentRange round-trips every integer grade 0..12', () => {
		for (let g = 0; g <= 12; g += 1) {
			const [lo, hi] = gradeToPercentRange(g);
			for (let p = lo; p <= hi; p += 1) {
				expect(percentToGrade(p)).toBe(g);
			}
		}
	});
});

describe('rating core: attendance tables (02 §4)', () => {
	it('covers every row of 1/2/3 lessons per week tables', () => {
		for (const lpw of [1, 2, 3] as LessonsPerWeek[]) {
			for (const row of CONVERSION_TABLES_V1.attendance[lpw]) {
				expect(missedToPercent(row.missed, lpw)).toBe(row.percent);
				expect(percentToGradeAtt(row.percent, lpw)).toBe(row.grade);
			}
		}
	});

	it('enforces D-12 fix: 16 missed @ 3 lessons/week = 20% (grade 3)', () => {
		expect(missedToPercent(16, 3)).toBe(20);
		expect(percentToGradeAtt(20, 3)).toBe(3);
	});

	it('gives 0% beyond table length (OQ-06)', () => {
		expect(missedToPercent(12, 1)).toBe(0);
		expect(missedToPercent(17, 2)).toBe(0);
		expect(missedToPercent(19, 3)).toBe(0);
		expect(percentToGradeAtt(0, 2)).toBe(0);
	});

	it('handles non-table percentages using step ladder (US-14)', () => {
		expect(percentToGradeAtt(85, 2)).toBe(10);
		expect(percentToGradeAtt(87, 2)).toBe(10);
		expect(percentToGradeAtt(88, 2)).toBe(10);
		expect(percentToGradeAtt(93, 2)).toBe(10);
		expect(percentToGradeAtt(94, 2)).toBe(11);
		expect(percentToGradeAtt(2, 2)).toBe(1);
		expect(approxMissedForPercent(85, 2)).toEqual({ missed: 3, exact: false });
		expect(approxMissedForPercent(88, 2)).toEqual({ missed: 2, exact: true });
	});

	it('noMixTables: attendance and general conversion differ for same percent', () => {
		expect(percentToGradeAtt(91, 1)).toBe(11);
		expect(percentToGrade(91)).toBe(10);
		expect(percentToGradeAtt(91, 1)).not.toBe(percentToGrade(91));
	});

	it('gradeToMissedRange returns min..max missed for a grade', () => {
		expect(gradeToMissedRange(10, 2)).toEqual([2, 3]);
		expect(gradeToMissedRange(12, 1)).toEqual([0, 0]);
		expect(gradeToMissedRange(0, 2)).toBeNull();
	});

	it('recalculates when lessonsPerWeek changes', () => {
		const missed = fieldFromMissed(2);
		expect(computeFieldView('att', missed, 1).percent).toBe(82);
		expect(computeFieldView('att', missed, 2).percent).toBe(88);
		expect(computeFieldView('att', missed, 3).percent).toBe(90);
	});
});

describe('rating core: computeResult golden vectors (02 §5)', () => {
	const baseT = { groupKind: 'T' as const, subjectKind: 'group' as const, subjectKey: 'acting', semester: 1 as const, lessonsPerWeek: 2 as const };
	const baseE = { groupKind: 'E' as const, subjectKind: 'group' as const, subjectKey: 'acting', semester: 1 as const, lessonsPerWeek: 2 as const };

	it('vector 1: T, att=10, ctl=10, work=9 → 10', () => {
		const res = computeResult({ na: false, att: fieldFromGrade(10), ctl: fieldFromGrade(10), work: fieldFromGrade(9) }, baseT);
		expect(res.state).toBe('num');
		expect(res.value).toBe(10);
		expect(res.weightedSum).toBe(2899);
	});

	it('vector 2: att=9, work=8 (no ctl) → 8 (8.495)', () => {
		const res = computeResult({ na: false, att: fieldFromGrade(9), work: fieldFromGrade(8) }, baseT);
		expect(res.state).toBe('num');
		expect(res.value).toBe(8);
		expect(res.weightedSum).toBe(1699);
	});

	it('vector 3: att=8, work=9 (no ctl) → 9 (8.505)', () => {
		const res = computeResult({ na: false, att: fieldFromGrade(8), work: fieldFromGrade(9) }, baseT);
		expect(res.state).toBe('num');
		expect(res.value).toBe(9);
		expect(res.weightedSum).toBe(1701);
	});

	it('vector 4: att=0 (0%), work=6, no ctl → NA (below threshold 4)', () => {
		const res = computeResult({ na: false, att: fieldFromPercent(0), work: fieldFromGrade(6) }, baseT);
		expect(res.state).toBe('NA');
		expect(res.reason).toBe('below');
		expect(res.rawGrade).toBe(3);
	});

	it('vector 5: att=4, work=4, no ctl → 4 (not < 4)', () => {
		const res = computeResult({ na: false, att: fieldFromGrade(4), work: fieldFromGrade(4) }, baseT);
		expect(res.state).toBe('num');
		expect(res.value).toBe(4);
	});

	it('vector 6: E, att=11, beh=12, work=10 → 11', () => {
		const res = computeResult({ na: false, att: fieldFromGrade(11), beh: fieldFromGrade(12), work: fieldFromGrade(10) }, baseE);
		expect(res.state).toBe('num');
		expect(res.value).toBe(11);
		expect(res.weightedSum).toBe(3299);
	});

	it('vector 7: missing work → INCOMPLETE', () => {
		const res = computeResult({ na: false, att: fieldFromGrade(10), work: EMPTY_FIELD }, baseT);
		expect(res.state).toBe('INCOMPLETE');
	});

	it('vector 8: explicit NA flag → NA (reason: flag)', () => {
		const res = computeResult({ na: true, att: fieldFromGrade(12), work: fieldFromGrade(12) }, baseT);
		expect(res.state).toBe('NA');
		expect(res.reason).toBe('flag');
	});

	it('respects custom naThreshold', () => {
		const res = computeResult({ na: false, att: fieldFromGrade(4), work: fieldFromGrade(4) }, { ...baseT, naThreshold: 5 });
		expect(res.state).toBe('NA');
		expect(res.reason).toBe('below');
		expect(DEFAULT_NA_THRESHOLD).toBe(4);
	});

	it('E semester 2 acting includes both beh and ctl', () => {
		const opts = { ...baseE, semester: 2 as const };
		const res = computeResult(
			{ na: false, att: fieldFromGrade(10), beh: fieldFromGrade(12), ctl: fieldFromGrade(8), work: fieldFromGrade(10) },
			opts
		);
		expect(res.componentCount).toBe(4);
		expect(res.weightedSum).toBe(990 + 1200 + 800 + 1010);
		expect(res.value).toBe(10);
	});

	it('roundHalfUpDiv handles exact .5 boundary upward', () => {
		expect(roundHalfUpDiv(19, 2)).toBe(10);
		expect(roundHalfUpDiv(17, 2)).toBe(9);
		expect(roundHalfUpDiv(8495, 1000)).toBe(8);
		expect(roundHalfUpDiv(8500, 1000)).toBe(9);
	});

	it('explainResult produces readable Ukrainian formula text', () => {
		const input = { na: false, att: fieldFromGrade(10), ctl: fieldFromGrade(7), work: fieldFromGrade(10) };
		const res = computeResult(input, baseT);
		expect(explainResult(input, baseT, res)).toContain('відвідування 10×0,99');
		expect(explainResult(input, baseT, res)).toContain('робота 10×1,01');
	});
});

describe('rating core: computeYear (02 §7)', () => {
	it('computes year grades per spec', () => {
		expect(computeYear({ state: 'num', value: 9, inputsCount: 2 }, { state: 'num', value: 10, inputsCount: 2 })).toEqual({ state: 'num', value: 10 });
		expect(computeYear({ state: 'num', value: 8, inputsCount: 2 }, { state: 'NA', reason: 'flag', inputsCount: 0 })).toEqual({ state: 'num', value: 8 });
		expect(computeYear({ state: 'NA', reason: 'below', inputsCount: 2 }, { state: 'num', value: 7, inputsCount: 2 })).toEqual({ state: 'num', value: 7 });
		expect(computeYear({ state: 'NA', reason: 'flag', inputsCount: 0 }, { state: 'NA', reason: 'below', inputsCount: 2 })).toEqual({ state: 'NA', reason: 'flag' });
		expect(computeYear({ state: 'num', value: 9, inputsCount: 2 }, { state: 'INCOMPLETE', inputsCount: 1 })).toEqual({ state: 'INCOMPLETE' });
		expect(computeYear(null, { state: 'num', value: 9, inputsCount: 2 })).toEqual({ state: 'INCOMPLETE' });
	});
});

describe('rating core: linked views (US-10…US-16)', () => {
	it('shows percentage range when source is grade', () => {
		expect(computeFieldView('work', fieldFromGrade(10), 2)).toEqual({ grade: 10, percentRange: [87, 92] });
		expect(computeFieldView('att', fieldFromGrade(10), 2)).toEqual({
			grade: 10,
			percentRange: [82, 93],
			missed: 2,
			missedRange: [2, 3],
			missedApprox: false
		});
	});
});

describe('rating core: readiness (US-30…US-33, US-56)', () => {
	it('requires all group subjects, active slots, and zero open conflicts', () => {
		const num = { state: 'num' as const, value: 9, inputsCount: 2 };
		const na = { state: 'NA' as const, reason: 'flag' as const, inputsCount: 0 };
		const inc = { state: 'INCOMPLETE' as const, inputsCount: 1 };

		expect(
			computeStudentReadiness({
				requiredSubjectKeys: ['acting', 'dance'],
				cells: [
					{ subjectKey: 'acting', kind: 'subject', result: num },
					{ subjectKey: 'dance', kind: 'subject', result: na },
					{ subjectKey: 'elective', kind: 'slot', slotState: 'pending', result: inc }
				],
				openConflictCount: 0
			}).ready
		).toBe(true);

		expect(
			computeStudentReadiness({
				requiredSubjectKeys: ['acting', 'dance'],
				cells: [
					{ subjectKey: 'acting', kind: 'subject', result: num },
					{ subjectKey: 'dance', kind: 'subject', result: na },
					{ subjectKey: 'elective', kind: 'slot', slotState: 'active', result: inc }
				],
				openConflictCount: 0
			}).ready
		).toBe(false);

		expect(
			computeStudentReadiness({
				requiredSubjectKeys: ['acting'],
				cells: [{ subjectKey: 'acting', kind: 'subject', result: num }],
				openConflictCount: 1
			}).ready
		).toBe(false);
	});
});

describe('rating core: property-based tests (fast-check)', () => {
	it('percentToGrade is monotonic over 0..100', () => {
		fc.assert(
			fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (a, b) => {
				if (a <= b) {
					expect(percentToGrade(a)).toBeLessThanOrEqual(percentToGrade(b));
				}
			})
		);
	});

	it('percentToGradeAtt is monotonic over 0..100 for every lpw', () => {
		fc.assert(
			fc.property(
				fc.constantFrom<LessonsPerWeek>(1, 2, 3),
				fc.integer({ min: 0, max: 100 }),
				fc.integer({ min: 0, max: 100 }),
				(lpw, a, b) => {
					if (a <= b) {
						expect(percentToGradeAtt(a, lpw)).toBeLessThanOrEqual(percentToGradeAtt(b, lpw));
					}
				}
			)
		);
	});

	it('grade → percentRange → grade is stable for both tables', () => {
		fc.assert(
			fc.property(fc.integer({ min: 0, max: 12 }), (g) => {
				const [lo, hi] = gradeToPercentRange(g);
				expect(percentToGrade(lo)).toBe(g);
				expect(percentToGrade(hi)).toBe(g);
			})
		);
		fc.assert(
			fc.property(fc.constantFrom<LessonsPerWeek>(1, 2, 3), fc.integer({ min: 0, max: 12 }), (lpw, g) => {
				const [lo, hi] = gradeToPercentRangeAtt(g, lpw);
				expect(percentToGradeAtt(lo, lpw)).toBe(g);
				expect(percentToGradeAtt(hi, lpw)).toBe(g);
			})
		);
	});

	it('work carries strictly >= weight than att on symmetric swaps', () => {
		fc.assert(
			fc.property(fc.integer({ min: 4, max: 12 }), fc.integer({ min: 4, max: 12 }), (x, y) => {
				const opts = { groupKind: 'T' as const, subjectKind: 'group' as const, subjectKey: 'acting', semester: 1 as const, lessonsPerWeek: 2 as const };
				const low = computeResult({ na: false, att: fieldFromGrade(Math.max(x, y)), work: fieldFromGrade(Math.min(x, y)) }, opts);
				const high = computeResult({ na: false, att: fieldFromGrade(Math.min(x, y)), work: fieldFromGrade(Math.max(x, y)) }, opts);
				expect(high.rawGrade ?? 0).toBeGreaterThanOrEqual(low.rawGrade ?? 0);
			})
		);
	});
});

describe('rating core: architectural invariants', () => {
	const coreDir = 'src/lib/ratings/core';
	const sourceFiles = readdirSync(coreDir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

	it('has zero forbidden imports (svelte, firebase, $app, window/document)', () => {
		for (const file of sourceFiles) {
			const content = readFileSync(join(coreDir, file), 'utf8');
			expect(content, file).not.toMatch(/from\s+['"](?:svelte|firebase|\$app)/);
			expect(content, file).not.toMatch(/\b(?:window|document|localStorage|sessionStorage)\b/);
		}
	});

	it('does not use Math.round in result.ts (integer arithmetic only)', () => {
		const path = join(coreDir, 'result.ts');
		expect(existsSync(path)).toBe(true);
		expect(readFileSync(path, 'utf8')).not.toMatch(/Math\.round\s*\(/);
	});
});
