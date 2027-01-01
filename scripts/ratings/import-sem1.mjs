/**
 * Імпорт 1-го семестру з експорту Google Таблиць (.private/exports/*.json) у Firestore (08 §3.3).
 *
 * Правила безпеки:
 * - За замовчуванням лише `--dry-run` / `--plan` (звіт без запису).
 * - Для запису у НЕ-`demo-*` проєкт обов'язковий прапорець `--i-am-the-owner`.
 * - Ідемпотентний: повторний запуск оновлює документи за детермінованим `cellId` без дублікатів.
 * - Константа підсумкової (вписана вручну поверх формули) НЕ переноситься —
 *   підсумкова перераховується модулем `ratingCalc`, а розбіжність фіксується в `golden-diffs.md`.
 *
 * Використання:
 *   npx tsx scripts/ratings/import-sem1.mjs --file .private/exports/sem1.json --dry-run
 *   GCLOUD_PROJECT=demo-ratings-test npx tsx scripts/ratings/import-sem1.mjs --file .private/exports/sem1.json --apply
 */
import { readFileSync } from 'node:fs';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { planSem1Import } from './lib/importParser.mjs';

function argValue(flag) {
	const idx = process.argv.indexOf(flag);
	return idx >= 0 ? process.argv[idx + 1] : undefined;
}

const file = argValue('--file');
const isApply = process.argv.includes('--apply');
const isOwner = process.argv.includes('--i-am-the-owner');
const projectId = process.env.GCLOUD_PROJECT ?? 'demo-ratings-test';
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
const { summary, prepared, nonIntegerInputs } = planSem1Import(raw, { yearId });

console.log(
	`PLAN (${projectId}, ${yearId}): groups=${summary.groups}, students=${summary.students}, cells=${summary.cells}, naAllDash=${summary.naAllDash}, partialDash=${summary.partialDash}, manualConstants=${summary.manualConstants}, nonIntegerInputs=${summary.nonIntegerCount}`
);
if (nonIntegerInputs.length > 0) {
	console.log(`WARNING: non-integer/out-of-range inputs detected: ${JSON.stringify(nonIntegerInputs.slice(0, 10))}`);
}

if (!isApply) {
	console.log('Dry-run (--dry-run): запис не виконувався.');
	process.exit(0);
}

if (getApps().length === 0) initializeApp({ projectId });
const db = getFirestore();
const batchSize = 350;
for (let i = 0; i < prepared.length; i += batchSize) {
	const batch = db.batch();
	for (const c of prepared.slice(i, i + batchSize)) {
		batch.set(
			db.collection('cells').doc(c.cellId),
			{
				id: c.cellId,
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
