import { describe, expect, it } from 'vitest';
import {
	ART_EXAMPLE,
	ART_RULES,
	FAQ,
	FILL_STEPS,
	MESSAGE_COLUMNS,
	MESSAGE_EXAMPLES,
	MESSAGE_INTRO,
	MESSAGE_RULES,
	REPORT_CARDS_NOTE,
	RETURN_HINTS
} from './teacherGuideInstructions';
import {
	LESSONS_PER_WEEK,
	PERCENT_GRADE_ROWS,
	missedRows,
	type LessonsPerWeek
} from './teacherGuidePercent';

/**
 * Інструкції перенесено на сторінку з Google-документів школи: ці перевірки
 * стережуть те, що ламається при ручному оновленні тексту (пропущений ключ,
 * зайвий апостроф, дірка в таблиці відсотків), а не саму педагогіку.
 */

const allTexts = (): string[] => [
	...FILL_STEPS.flatMap((s) => [s.text, ...(s.subs ?? [])]),
	...FAQ.flatMap((f) => [f.question, f.answer]),
	MESSAGE_INTRO,
	...MESSAGE_RULES,
	...MESSAGE_COLUMNS.flatMap((c) => [c.who, c.columns]),
	...[...MESSAGE_EXAMPLES, ART_EXAMPLE].flatMap((e) => [e.title, ...e.lines]),
	...ART_RULES,
	...REPORT_CARDS_NOTE,
	...RETURN_HINTS.flatMap((h) => [h.who, h.text])
];

describe('інструкція на сторінці: дані', () => {
	it('ключі кроків, запитань, прикладів і підказок унікальні', () => {
		for (const ids of [
			FILL_STEPS.map((s) => s.id),
			FAQ.map((f) => f.id),
			[...MESSAGE_EXAMPLES, ART_EXAMPLE].map((e) => e.id),
			MESSAGE_COLUMNS.map((c) => c.id),
			RETURN_HINTS.map((h) => h.id)
		]) {
			expect(new Set(ids).size).toBe(ids.length);
		}
	});

	it('кожне запитання має непорожню відповідь, а кроки — текст', () => {
		for (const f of FAQ) {
			expect(f.question.trim().length, f.id).toBeGreaterThan(3);
			expect(f.answer.trim().length, f.id).toBeGreaterThan(3);
		}
		for (const s of FILL_STEPS) expect(s.text.trim().length, s.id).toBeGreaterThan(3);
	});

	it('форма доступу є лише в одному запитанні й воно про доступ', () => {
		const withForm = FAQ.filter((f) => f.accessForm);
		expect(withForm.map((f) => f.id)).toEqual(['no-access']);
	});

	it('усі тексти з одним видом апострофа (’), без порожніх рядків-текстів', () => {
		const texts = allTexts().filter((t) => t !== '');
		expect(texts.filter((t) => t.includes("'"))).toEqual([]);
		expect(texts.filter((t) => t.trim() !== t)).toEqual([]);
	});

	it('в інструкції немає посилань на Google Документи: усе читається на сторінці', () => {
		expect(allTexts().filter((t) => /docs\.google\.com|drive\.google\.com|https?:\/\//i.test(t))).toEqual([]);
	});

	it('приклади повідомлень не містять справжніх імен: лише «Прізвище …»', () => {
		for (const e of [...MESSAGE_EXAMPLES, ART_EXAMPLE]) {
			const students = e.lines.filter((l) => /\d+\s+\d+/.test(l) && !/уроків/.test(l));
			expect(students.length, e.id).toBeGreaterThan(0);
			for (const l of students) expect(l, e.id).toMatch(/^Прізвище /);
		}
	});
});

describe('таблиці відсотків', () => {
	it('для 1, 2 і 3 уроків на тиждень — 10, 15 і 17 рядків, пропуски підряд з 1', () => {
		const sizes = LESSONS_PER_WEEK.map((n) => missedRows(n).length);
		expect(sizes).toEqual([10, 15, 17]);
		for (const n of LESSONS_PER_WEEK) {
			expect(missedRows(n).map((r) => r.missed)).toEqual(
				Array.from({ length: missedRows(n).length }, (_, i) => i + 1)
			);
		}
	});

	it('чим більше пропусків, тим не вище відсоток і оцінка', () => {
		for (const n of LESSONS_PER_WEEK) {
			const rows = missedRows(n as LessonsPerWeek);
			for (let i = 1; i < rows.length; i++) {
				expect(rows[i].percent, `${n}/${rows[i].missed}`).toBeLessThanOrEqual(rows[i - 1].percent);
				expect(rows[i].grade, `${n}/${rows[i].missed}`).toBeLessThanOrEqual(rows[i - 1].grade);
			}
		}
	});

	it('проміжки «відсоток — оцінка» покривають 0–100 без дірок і перекриттів', () => {
		expect(PERCENT_GRADE_ROWS[0].from).toBe(0);
		expect(PERCENT_GRADE_ROWS.at(-1)?.to).toBe(100);
		for (let i = 1; i < PERCENT_GRADE_ROWS.length; i++) {
			expect(PERCENT_GRADE_ROWS[i].from).toBe(PERCENT_GRADE_ROWS[i - 1].to + 1);
			expect(PERCENT_GRADE_ROWS[i].grade).toBe(PERCENT_GRADE_ROWS[i - 1].grade + 1);
		}
	});
});
