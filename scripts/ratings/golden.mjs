/**
 * Золота звірка розрахунків нової системи з експортом Google Таблиць (02 §9.2, 08 §3.4).
 *
 * БЕЗ імен учнів: у звіті лише код групи, предмет і № учня.
 * Використання:
 *   npx tsx scripts/ratings/golden.mjs --file .private/exports/sem1.json --out .private/exports/golden-diffs.md
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { computeResult, DEFAULT_NA_THRESHOLD } from '../../src/lib/ratings/core/index.ts';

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
const groups = Array.isArray(raw.groups) ? raw.groups : [];

function parseInput(val, isBeh) {
	if (val === undefined || val === null || val === '') return { kind: 'empty' };
	const trimmed = String(val).trim();
	if (trimmed === '-' || trimmed === '—') return { kind: 'dash' };
	const n = Number(trimmed.replace('%', '').replace(',', '.').trim());
	if (!Number.isFinite(n)) return { kind: 'empty' };
	const intVal = Math.round(n);
	return isBeh
		? { kind: 'num', src: 'grade', grade: Math.min(12, Math.max(0, intVal)) }
		: { kind: 'num', src: 'percent', percent: Math.min(100, Math.max(0, intVal)) };
}

function normShown(shown) {
	if (shown === undefined || shown === null || shown === '') return 'INCOMPLETE';
	const s = String(shown).trim();
	if (s === 'ф' || s === 'Φ') return 'INCOMPLETE';
	if (/^na$/i.test(s) || /^н\/?а$/i.test(s)) return 'NA';
	const n = Number(s);
	return Number.isFinite(n) ? String(n) : s;
}

let total = 0;
let matched = 0;
let unexplained = 0;
const diffs = [];

for (const g of groups) {
	const groupKind = g.kind === 'E' ? 'E' : 'T';
	for (const s of g.subjects ?? []) {
		const lpw = s.lessonsPerWeek === 1 || s.lessonsPerWeek === 3 ? s.lessonsPerWeek : 2;
		for (const [no, rec] of Object.entries(s.students ?? {})) {
			total += 1;
			const inp = rec.inputs ?? {};
			const attR = parseInput(inp.att, false);
			const workR = parseInput(inp.work, false);
			const midKey = groupKind === 'E' && !s.isSlot ? 'beh' : 'ctl';
			const midR = parseInput(inp[midKey], midKey === 'beh');
			const allDash = attR.kind === 'dash' && workR.kind === 'dash' && (midR.kind === 'dash' || midR.kind === 'empty');
			const partialDash = !allDash && (attR.kind === 'dash' || workR.kind === 'dash');

			const res = computeResult(
				{
					na: allDash,
					att: attR.kind === 'num' ? attR : undefined,
					beh: midKey === 'beh' && midR.kind === 'num' ? midR : undefined,
					ctl: midKey === 'ctl' && midR.kind === 'num' ? midR : undefined,
					work: workR.kind === 'num' ? workR : undefined
				},
				{
					groupKind,
					subjectKind: s.isSlot ? (s.key === 'indSpeech' ? 'slotIndSpeech' : 'slotElective') : 'group',
					subjectKey: s.key,
					semester: 1,
					lessonsPerWeek: lpw,
					naThreshold: DEFAULT_NA_THRESHOLD
				}
			);

			const calcStr = res.state === 'num' ? String(res.value) : res.state;
			const shownStr = normShown(rec.finalShown);
			if (calcStr === shownStr) {
				matched += 1;
				continue;
			}

			let reason = 'UNEXPLAINED';
			if (rec.finalIsConstant) reason = 'manual-constant';
			else if (partialDash) reason = 'partial-dash';
			else unexplained += 1;

			diffs.push({ group: g.code, subject: s.key, no, calc: calcStr, shown: shownStr, reason });
		}
	}
}

const pct = total > 0 ? ((matched / total) * 100).toFixed(2) : '0.00';
const lines = [
	'# Золота звірка (golden-diffs)',
	'',
	`- Усього клітинок: **${total}**`,
	`- Повний збіг: **${matched}** (${pct}%)`,
	`- Розбіжностей: **${diffs.length}**`,
	`- Нез'ясованих: **${unexplained}**`,
	'',
	'| Група | Предмет | № | Система | Таблиця | Причина |',
	'|---|---|---|---|---|---|',
	...diffs.map((d) => `| ${d.group} | ${d.subject} | ${d.no} | ${d.calc} | ${d.shown} | ${d.reason} |`)
];

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, lines.join('\n') + '\n', 'utf8');
console.log(`Golden check: ${matched}/${total} matched (${pct}%), diffs=${diffs.length}, unexplained=${unexplained} -> ${outFile}`);
if (unexplained > 0) process.exit(1);
