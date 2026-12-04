import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROJECT_PREFIX, storagePrefixFor } from './lib/config/storage';

describe('STORAGE-NAMESPACE-v10 registry', () => {
	it('registers this project in both environments', () => {
		const context = readFileSync('PROJECT-CONTEXT.md', 'utf8');
		const section = context.split('## Реєстр префіксів на спільному origin')[1]?.split('\n## ')[0] ?? '';
		const row = section.split('\n').find((line) => line.includes('| teatralo4ka.odesa.ua ')) ?? '';

		expect(row).toContain(`\`${PROJECT_PREFIX}\``);
		expect(row).toContain(`\`${storagePrefixFor('dev')}\``);
	});

	it('contains no prefix that overlaps another registered namespace', () => {
		const context = readFileSync('PROJECT-CONTEXT.md', 'utf8');
		const section = context.split('## Реєстр префіксів на спільному origin')[1]?.split('\n## ')[0] ?? '';
		const prefixes = [...section.matchAll(/^\|\s*[^|]+\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|/gm)]
			.flatMap((match) => [match[1], match[2]]);

		expect(prefixes).toContain(PROJECT_PREFIX);
		expect(prefixes).toContain(storagePrefixFor('dev'));
		const overlaps = prefixes.flatMap((a, i) =>
			prefixes.filter((b, j) => i !== j && (a.startsWith(b) || b.startsWith(a))).map((b) => `${a} → ${b}`)
		);
		expect(overlaps).toEqual([]);
	});
});
