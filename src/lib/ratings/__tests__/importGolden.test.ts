import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normShown, parseInputCell, planSem1Import, runGoldenCheck } from '../../../../scripts/ratings/lib/importParser.mjs';

const fixture = JSON.parse(readFileSync('scripts/ratings/fixtures/synthetic-sem1.json', 'utf8'));

describe('R3-03: import-sem1 and golden parser', () => {
	it('parses empty, dash, percent, comma decimals, and flags non-integer/out-of-range values', () => {
		expect(parseInputCell('', false)).toEqual({ kind: 'empty' });
		expect(parseInputCell('-', false)).toEqual({ kind: 'dash' });
		expect(parseInputCell('—', true)).toEqual({ kind: 'dash' });
		expect(parseInputCell('94%', false)).toEqual({ kind: 'num', src: 'percent', percent: 94 });
		expect(parseInputCell('11', true)).toEqual({ kind: 'num', src: 'grade', grade: 11 });
		expect(parseInputCell('93,5%', false)).toMatchObject({
			kind: 'num',
			src: 'percent',
			percent: 94,
			rawNumber: 93.5,
			nonInteger: true
		});
		expect(parseInputCell('105', false)).toMatchObject({
			kind: 'num',
			percent: 100,
			rawNumber: 105,
			outOfRange: true
		});
		expect(parseInputCell('abc', false)).toEqual({ kind: 'invalid', raw: 'abc' });
	});

	it('normalizes shown values cleanly', () => {
		expect(normShown('')).toBe('INCOMPLETE');
		expect(normShown('ф')).toBe('INCOMPLETE');
		expect(normShown('н/а')).toBe('NA');
		expect(normShown('NA')).toBe('NA');
		expect(normShown('10')).toBe('10');
	});

	it('produces deterministic idempotent cell IDs and counts NA/constants/non-integer', () => {
		const p1 = planSem1Import(fixture, { yearId: '2026-2027' });
		const p2 = planSem1Import(fixture, { yearId: '2026-2027' });
		expect(p1.summary).toEqual({
			groups: 2,
			students: 5,
			cells: 5,
			naAllDash: 1,
			partialDash: 0,
			manualConstants: 1,
			nonIntegerCount: 1
		});
		expect(p1.prepared.map((c) => c.cellId)).toEqual(p2.prepared.map((c) => c.cellId));
		expect(new Set(p1.prepared.map((c) => c.cellId)).size).toBe(5);
	});

	it('flags manual constants and non-integer inputs explicitly in golden report', () => {
		const g = runGoldenCheck(fixture, { yearId: '2026-2027' });
		expect(g.total).toBe(5);
		expect(g.nonIntegerInputs).toHaveLength(1);
		expect(g.diffs.some((d) => d.reason === 'manual-constant')).toBe(true);
		expect(g.diffs.some((d) => d.reason.startsWith('non-integer-or-range('))).toBe(true);
		expect(g.unexplained).toBe(0);
		expect(g.markdown).toContain('Дробових/поза діапазоном: **1**');
	});
});
