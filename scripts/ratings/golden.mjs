/**
 * Золота звірка розрахунків нової системи з експортом Google Таблиць (02 §9.2, 08 §3.4).
 *
 * БЕЗ імен учнів: у звіті лише код групи, предмет і № учня.
 * Використання:
 *   npx tsx scripts/ratings/golden.mjs --file .private/exports/sem1.json --out .private/exports/golden-diffs.md
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { runGoldenCheck } from './lib/importParser.mjs';

function argValue(flag) {
	const idx = process.argv.indexOf(flag);
	return idx >= 0 ? process.argv[idx + 1] : undefined;
}

const file = argValue('--file');
const outFile = argValue('--out') ?? '.private/exports/golden-diffs.md';
if (!file) {
	console.error('Вкажіть --file <шлях до JSON експорту>');
	process.exit(2);
}

const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const res = runGoldenCheck(raw);

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, res.markdown, 'utf8');
console.log(
	`Golden check: ${res.matched}/${res.total} matched (${res.pct}%), diffs=${res.diffs.length}, nonInt=${res.nonIntegerInputs.length}, unexplained=${res.unexplained} -> ${outFile}`
);
if (res.unexplained > 0) process.exit(1);
