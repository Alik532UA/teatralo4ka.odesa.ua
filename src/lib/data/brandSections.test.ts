/**
 * Плитки й ліва панель брендбуку ведуть на якорі сторінки. Перелік один
 * (`brandSections.ts`), а самі якорі стоять у компонентах розділів, тож
 * перейменований `id` лишив би мертве посилання без жодної помилки.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRAND_OVERVIEW, BRAND_RULES_ANCHOR, BRAND_SECTIONS, brandCountLabel } from './brandSections';

const DIR = 'src/lib/components/brand';
const markup = [
	'src/routes/projects/brandbook/+page.svelte',
	...readdirSync(DIR)
		.filter((name) => name.endsWith('.svelte'))
		.map((name) => join(DIR, name))
]
	.map((path) => readFileSync(path, 'utf-8'))
	.join('\n');

describe('розділи брендбуку', () => {
	it.each(BRAND_SECTIONS.map((s) => s.id))('якір «%s» є на сторінці', (id) => {
		expect(markup).toContain(`id="${id}"`);
	});

	it('блок огляду й правила використання мають свої якорі', () => {
		expect(markup).toContain('id={BRAND_OVERVIEW.id}');
		expect(markup).toContain('id={BRAND_RULES_ANCHOR}');
		const ids = BRAND_SECTIONS.map((s): string => s.id);
		expect(ids).not.toContain(BRAND_OVERVIEW.id);
		expect(ids).not.toContain(BRAND_RULES_ANCHOR);
	});

	it('відмінює кількість', () => {
		const section = BRAND_SECTIONS[0];
		const label = (count: number, isEn = false) => brandCountLabel({ ...section, count }, isEn);
		expect([1, 4, 14, 21].map((n) => label(n))).toEqual([
			'1 варіант',
			'4 варіанти',
			'14 варіантів',
			'21 варіант'
		]);
		expect([1, 4].map((n) => label(n, true))).toEqual(['1 variant', '4 variants']);
	});
});
