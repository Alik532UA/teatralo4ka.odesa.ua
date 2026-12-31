/**
 * Імпорт 1-го семестру з експорту Google Таблиць (.private/exports/*.json) у Firestore (08 §3.3).
 *
 * Правила безпеки:
 * - За замовчуванням лише `--plan` (звіт без запису).
 * - Для запису у НЕ-`demo-*` проєкт обов'язковий прапорець `--i-am-the-owner`.
 * - Ідемпотентний: повторний запуск оновлює документи без дублікатів.
 * - Константа підсумкової (вписана вручну поверх формули) НЕ переноситься —
 *   підсумкова перераховується модулем `ratingCalc`, а розбіжність фіксується в `golden-diffs.md`.
 *
 * Використання:
 *   npx tsx scripts/ratings/import-sem1.mjs --file .private/exports/sem1.json --plan
 *   GCLOUD_PROJECT=demo-ratings npx tsx scripts/ratings/import-sem1.mjs --file .private/exports/sem1.json --apply
 */
import { readFileSync } from 'node:fs';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { computeResult, DEFAULT_NA_THRESHOLD } from '../../src/lib/ratings/core/index.ts';

function argValue(flag) {
	const idx = process.argv.indexOf(flag);
	return idx >= 0 ? process.argv[idx + 1] : undefined;
}

const file = argValue('--file');
const isApply = process.argv.includes('--apply');
const isOwner = process.argv.includes('--i-am-the-owner');
const projectId = process.env.GCLOUD_PROJECT ?? 'demo-ratings';
const yearId = argValue('--year') ?? '2026-2027';

if (!file) {
	console.error('Вкажіть --file <шлях до JSON експорту>');
	process.exit(2);
}
if (isApply && !projectId.startsWith('demo-') && !isOwner) {
	console.error(`REFUSED: запис у не-demo проєкт ${projectId} вимагає --i-am-the-owner`);
	process.exit(1);
}

const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const groups = Array.isArray(raw.groups) ? raw.groups : [];

function parseInputCell(val, isBeh = false) {
	if (val === undefined || val === null || val === '') return { kind: 'empty' };
	const trimmed = String(val).trim();
	if (trimmed === '-' || trimmed === '—') return { kind: 'dash' };
	const num = Number(trimmed.replace('%', '').replace(',', '.').trim());
	if (!Number.isFinite(num)) return { kind: 'empty' };
	const intVal = Math.round(num);
	if (isBeh) return { kind: 'num', src: 'grade', grade: Math.min(12, Math.max(0, intVal)) };
	return { kind: 'num', src: 'percent', percent: Math.min(100, Math.max(0, intVal)) };
}

let totalStudents = 0;
let totalCells = 0;
let dashSubjects = 0;
let partialDash = 0;
let constants = 0;
const prepared = [];

for (const g of groups) {
	const groupKind = g.kind === 'E' ? 'E' : 'T';
	const groupId = `${yearId}_${g.code}`;
	const subjects = Array.isArray(g.subjects) ? g.subjects : [];
	for (const s of subjects) {
		const lpw = s.lessonsPerWeek === 1 || s.lessonsPerWeek === 3 ? s.lessonsPerWeek : 2;
		const stuMap = s.students ?? {};
		for (const [noStr, rec] of Object.entries(stuMap)) {
			const no = Number(noStr);
			const inp = rec.inputs ?? {};
			const attRaw = parseInputCell(inp.att, false);
			const workRaw = parseInputCell(inp.work, false);
			const midKey = groupKind === 'E' && !s.isSlot ? 'beh' : 'ctl';
			const midRaw = parseInputCell(inp[midKey], midKey === 'beh');

			const allDash =
				attRaw.kind === 'dash' &&
				workRaw.kind === 'dash' &&
				(midRaw.kind === 'dash' || midRaw.kind === 'empty');
			if (allDash) dashSubjects += 1;
			else if (attRaw.kind === 'dash' || workRaw.kind === 'dash') partialDash += 1;
			if (rec.finalIsConstant) constants += 1;

			const att = attRaw.kind === 'num' ? attRaw : undefined;
			const work = workRaw.kind === 'num' ? workRaw : undefined;
			const beh = midKey === 'beh' && midRaw.kind === 'num' ? midRaw : undefined;
			const ctl = midKey === 'ctl' && midRaw.kind === 'num' ? midRaw : undefined;

			const result = computeResult(
				{ na: allDash, att, beh, ctl, work },
				{
					groupKind,
					subjectKind: s.isSlot ? (s.key === 'indSpeech' ? 'slotIndSpeech' : 'slotElective') : 'group',
					subjectKey: s.key,
					semester: 1,
					lessonsPerWeek: lpw,
					naThreshold: DEFAULT_NA_THRESHOLD
				}
			);

			prepared.push({
				groupId,
				studentId: `${g.code}_no${no}`,
				no,
				subjectKey: s.key,
				lessonsPerWeek: lpw,
				na: allDash,
				att,
				beh,
				ctl,
				work,
				result,
				finalShown: rec.finalShown,
				finalIsConstant: Boolean(rec.finalIsConstant)
			});
			totalCells += 1;
		}
	}
	totalStudents += Object.keys(g.roster ?? {}).length;
}

console.log(
	`PLAN (${projectId}, ${yearId}): groups=${groups.length}, students=${totalStudents}, cells=${totalCells}, naAllDash=${dashSubjects}, partialDash=${partialDash}, manualConstants=${constants}`
);

if (!isApply) {
	console.log('Dry-run (--plan): запис не виконувався.');
	process.exit(0);
}

if (getApps().length === 0) initializeApp({ projectId });
const db = getFirestore();
const batchSize = 350;
for (let i = 0; i < prepared.length; i += batchSize) {
	const batch = db.batch();
	for (const c of prepared.slice(i, i + batchSize)) {
		const cellId = `${yearId}_${c.studentId}_${c.subjectKey}`;
		batch.set(
			db.collection('cells').doc(cellId),
			{
				id: cellId,
				yearId,
				groupId: c.groupId,
				studentId: c.studentId,
				subjectKey: c.subjectKey,
				kind: 'subject',
				lessonsPerWeek: c.lessonsPerWeek,
				readers: [],
				writers: [],
				s1: {
					na: c.na,
					...(c.att ? { att: { src: c.att.src, ...(c.att.percent !== undefined ? { percent: c.att.percent } : {}), t: Date.now() } } : {}),
					...(c.beh ? { beh: { src: 'grade', grade: c.beh.grade, t: Date.now() } } : {}),
					...(c.ctl ? { ctl: { src: c.ctl.src, ...(c.ctl.percent !== undefined ? { percent: c.ctl.percent } : {}), t: Date.now() } } : {}),
					...(c.work ? { work: { src: c.work.src, ...(c.work.percent !== undefined ? { percent: c.work.percent } : {}), t: Date.now() } } : {}),
					result: {
						state: c.result.state,
						inputsCount: c.result.inputsCount,
						...(c.result.value !== undefined ? { value: c.result.value } : {}),
						...(c.result.rawGrade !== undefined ? { rawGrade: c.result.rawGrade } : {}),
						...(c.result.reason !== undefined ? { reason: c.result.reason } : {})
					}
				},
				s2: null,
				final: { year: null },
				tv: 'v1',
				calcV: 1,
				updatedAt: Timestamp.now(),
				updatedBy: 'import-sem1'
			},
			{ merge: true }
		);
	}
	await batch.commit();
}
console.log(`APPLIED: ${prepared.length} cells written to ${projectId}.`);
