import { describe, expect, it } from 'vitest';
import { applyChangesPayloadSchema, fieldValueSchema, pinSchema, semesterCellSchema } from './index.ts';

describe('rating schemas', () => {
	it('normalizes valid 6-char PIN and rejects forbidden alphabet chars', () => {
		expect(pinSchema.parse('12-34 56')).toBe('123456');
		expect(pinSchema.safeParse('ABCD23').success).toBe(false);
		expect(pinSchema.safeParse('1234567').success).toBe(false);
		expect(pinSchema.safeParse('123').success).toBe(false);
	});

	it('validates FieldValue discriminated union strictly', () => {
		expect(fieldValueSchema.safeParse({ kind: 'empty' }).success).toBe(true);
		expect(fieldValueSchema.safeParse({ kind: 'num', src: 'percent', percent: 88 }).success).toBe(true);
		expect(fieldValueSchema.safeParse({ kind: 'num', src: 'percent', percent: 101 }).success).toBe(false);
		expect(fieldValueSchema.safeParse({ kind: 'num', src: 'percent' }).success).toBe(false);
		expect(fieldValueSchema.safeParse({ kind: 'num', src: 'grade', grade: 13 }).success).toBe(false);
		expect(fieldValueSchema.safeParse({ kind: 'num', src: 'missed', missed: 0, extra: 1 }).success).toBe(false);
	});

	it('limits applyChanges batch to 1..25 items', () => {
		const one = {
			cellId: '2026-2027_s1_acting',
			sem: 1 as const,
			field: 'att' as const,
			value: { kind: 'num' as const, src: 'missed' as const, missed: 1 },
			t: 1000
		};
		expect(applyChangesPayloadSchema.safeParse({ opId: '12345678-1234-4123-8123-1234567890ab', changes: [one] }).success).toBe(true);
		expect(applyChangesPayloadSchema.safeParse({ opId: '12345678-1234-4123-8123-1234567890ab', changes: [] }).success).toBe(false);
		expect(
			applyChangesPayloadSchema.safeParse({
				opId: '12345678-1234-4123-8123-1234567890ab',
				changes: Array.from({ length: 26 }, () => one)
			}).success
		).toBe(false);
	});

	it('accepts optional naUpdatedAt timestamp on semesterCellSchema', () => {
		expect(
			semesterCellSchema.safeParse({
				na: true,
				naUpdatedAt: 1700000000000,
				result: { state: 'NA', reason: 'flag', inputsCount: 0 }
			}).success
		).toBe(true);
	});
});
