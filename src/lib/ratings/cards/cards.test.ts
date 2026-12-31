import { describe, expect, it } from 'vitest';
import {
	buildCardRows,
	cardPdfFileName,
	cardZipFileName,
	fitSingleLine,
	formatCardPersonName,
	sanitizeFileName
} from './layout.ts';

describe('report card layout helpers (06)', () => {
	it('formats student and teacher names with uppercase surname', () => {
		expect(formatCardPersonName('Тестовий Учень')).toBe('Учень ТЕСТОВИЙ');
		expect(formatCardPersonName('Іваненко Марія-Анна')).toBe('Марія-Анна ІВАНЕНКО');
	});

	it('sanitizes Windows-forbidden filename characters and trailing dots', () => {
		expect(sanitizeFileName('6Т-18: Тестовий/Учень?.')).toBe('6Т-18 Тестовий Учень');
		expect(cardPdfFileName('6Т-18', 'Тестовий Учень')).toBe('6Т-18 Тестовий Учень.pdf');
		expect(cardPdfFileName('6Т-18', 'Тестовий Учень', true)).toBe('Тестовий Учень.pdf');
		expect(cardZipFileName('6Т-18', 1)).toBe('Табелі 6Т-18 І семестр.zip');
	});

	it('excludes NA, incomplete, and pending slots, shifting rows up and keeping ctl grade', () => {
		const rows = buildCardRows(
			[
				{
					subjectKey: 'acting',
					kind: 'subject',
					order: 10,
					lessonsPerWeek: 2,
					s1: { na: false, result: { state: 'num', value: 10 } },
					s2: null
				},
				{
					subjectKey: 'dance',
					kind: 'subject',
					order: 20,
					lessonsPerWeek: 1,
					s1: { na: true, result: { state: 'NA' } },
					s2: null
				},
				{
					subjectKey: 'elective',
					kind: 'slot',
					slot: 'elective',
					slotState: 'pending',
					order: 210,
					lessonsPerWeek: 1,
					s1: { na: false, result: { state: 'num', value: 12 } },
					s2: null
				},
				{
					subjectKey: 'indSpeech',
					kind: 'slot',
					slot: 'indSpeech',
					slotState: 'active',
					order: 200,
					lessonsPerWeek: 1,
					s1: { na: false, ctl: { kind: 'num', src: 'percent', percent: 90 }, result: { state: 'num', value: 11 } },
					s2: null
				}
			],
			(k) => (k === 'acting' ? 'Акторська майстерність' : k),
			1
		);
		expect(rows.map((r) => r.title)).toEqual(['Акторська майстерність', 'Сценічне мовлення (індивідуальне)']);
		expect(rows[1].ctl1).toBe(10); // 90% → grade 10 (NOT 90!)
	});

	it('throws when more than 12 subjects are present', () => {
		const many = Array.from({ length: 13 }, (_, i) => ({
			subjectKey: `s${i}`,
			kind: 'subject' as const,
			order: i,
			lessonsPerWeek: 1 as const,
			s1: { na: false, result: { state: 'num' as const, value: 9 } },
			s2: null
		}));
		expect(() => buildCardRows(many, (k) => k, 1)).toThrow(/максимум 12/);
	});

	it('fitSingleLine compresses spaces and font size down to >= 11pt across 20 long cases', () => {
		const approxMeasure = (text: string, size: number) => text.length * size * 0.48;
		for (let i = 0; i < 20; i += 1) {
			const res = fitSingleLine(
				[
					'Відділення естетичного виховання,',
					`Викладач з фаху Довгопрізвищний${'а'.repeat(i)} ОЛЕКСАНДР,`,
					'2026 / 2027 навчальний рік'
				],
				approxMeasure,
				728,
				14,
				11
			);
			expect(res.fontSize).toBeGreaterThanOrEqual(11);
			expect(res.fontSize).toBeLessThanOrEqual(14);
			expect(res.text.includes('\n')).toBe(false);
		}
	});
});
