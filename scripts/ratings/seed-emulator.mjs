/**
 * Скрипт засіву емулятора `demo-ratings` повністю вигаданою школою (09, Етап 2).
 *
 * БЕЗ жодних реальних імен учнів або оцінок.
 * Використання:
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8184 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9196 node scripts/ratings/seed-emulator.mjs
 */
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { createHmac, randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';

const PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-ratings';
const PEPPER = process.env.PIN_PEPPER ?? 'emulator-only-local-pepper-do-not-use-in-prod';

if (!PROJECT.startsWith('demo-') && process.argv.includes('--allow-non-demo') === false) {
	console.error(`REFUSED: seed-emulator.mjs працює лише з demo-* проєктами (отримано ${PROJECT}).`);
	process.exit(1);
}

if (getApps().length === 0) {
	initializeApp({ projectId: PROJECT });
}
const db = getFirestore();
const auth = getAuth();

function hashPin(pin, saltBase64) {
	const derived = scryptSync(pin, Buffer.from(saltBase64, 'base64'), 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
	return createHmac('sha256', PEPPER).update(derived).digest('base64');
}

const YEAR = '2026-2027';

const ADMIN_EMAIL = 'admin@demo.test';
const ADMIN_PASSWORD = 'EmulatorAdminPassword123!';

// Фіксовані тестові PIN (виключно для локального емулятора!)
const TEACHERS = [
	{ id: 'test-master-t', displayName: 'Тестова Майстриня Театр', shortName: 'Тестова М.Т.', subjects: ['acting', 'stageSpeech', 'indSpeech'], pin: '482923', confirmed: true },
	{ id: 'test-master-e', displayName: 'Тестовий Майстер Естет', shortName: 'Тестовий М.Е.', subjects: ['acting', 'fairyTale'], pin: '482934', confirmed: true },
	{ id: 'test-dance', displayName: 'Тестова Хореографиня', shortName: 'Тестова Х.Т.', subjects: ['dance'], pin: '482945', confirmed: true },
	{ id: 'test-vocal', displayName: 'Тестовий Вокаліст', shortName: 'Тестовий В.О.', subjects: ['vocal', 'elective'], pin: '482956', confirmed: false },
	{ id: 'test-speech', displayName: 'Тестова Мовленниця', shortName: 'Тестова М.С.', subjects: ['stageSpeech', 'indSpeech'], pin: '482967', confirmed: true },
	{ id: 'test-disabled', displayName: 'Тестовий Відключений', shortName: 'Тестовий В.І.', subjects: ['dance'], pin: '482978', active: false, confirmed: true }
];

const GROUPS = [
	{
		id: `${YEAR}_6Т-18`,
		yearId: YEAR,
		code: '6Т-18',
		department: 'T',
		kind: 'T',
		masterTeacherIds: ['test-master-t'],
		subjects: [
			{ key: 'acting', lessonsPerWeek: 2, order: 10 },
			{ key: 'stageSpeech', lessonsPerWeek: 1, order: 20 },
			{ key: 'dance', lessonsPerWeek: 2, order: 30 },
			{ key: 'vocal', lessonsPerWeek: 1, order: 40 }
		],
		slots: { indSpeech: true, elective: true }
	},
	{
		id: `${YEAR}_2Е-1`,
		yearId: YEAR,
		code: '2Е-1',
		department: 'E',
		kind: 'E',
		masterTeacherIds: ['test-master-e'],
		subjects: [
			{ key: 'acting', lessonsPerWeek: 2, order: 10 },
			{ key: 'fairyTale', lessonsPerWeek: 1, order: 20 },
			{ key: 'dance', lessonsPerWeek: 1, order: 30 }
		],
		slots: { indSpeech: true, elective: true }
	}
];

async function seed() {
	// Адмін для емулятора
	try {
		await auth.getUserByEmail(ADMIN_EMAIL);
	} catch {
		const u = await auth.createUser({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
		await auth.setCustomUserClaims(u.uid, { role: 'admin' });
	}

	// Рік і налаштування
	await db.collection('years').doc(YEAR).set({
		id: YEAR,
		status: 'active',
		semesters: {
			'1': { start: '2026-09-01', end: '2026-12-31', frozen: false, deadline: '2026-12-28' },
			'2': { start: '2027-01-10', end: '2027-05-31', frozen: false, deadline: null }
		},
		naThreshold: 4,
		tablesVersion: 'v1',
		calcVersion: 1,
		ui: { otherSubjects: 'hidden' }
	});

	await db.collection('settings').doc('cards').set({
		director: 'Олена ТКАЧ',
		deputy: 'Оксана ПАНЧЕНКО',
		includeNA: false,
		departments: {
			E: 'Відділення естетичного виховання',
			T: 'Театральне відділення',
			MT: 'Відділення музичного театру',
			M: 'Інструментальне відділення',
			ART: 'Художнє відділення'
		}
	});
	await db.collection('settings').doc('ui').set({ otherSubjects: 'hidden', supportUrl: 'https://t.me/alik532' });

	// Предмети
	const subjects = [
		['acting', 'Акторська майстерність', 'Акторська', 'group', 10],
		['stageSpeech', 'Сценічне мовлення', 'Сц. мова', 'group', 20],
		['dance', 'Танець', 'Танець', 'group', 30],
		['vocal', 'Вокал', 'Вокал', 'group', 40],
		['fairyTale', 'Казкотерапія', 'Казка', 'group', 50],
		['indSpeech', 'Сценічне мовлення (індивідуальне)', 'Інд. мова', 'slotIndSpeech', 200],
		['elective', 'Предмет за вибором', 'За вибором', 'slotElective', 210]
	];
	for (const [key, title, short, kind, order] of subjects) {
		await db.collection('subjects').doc(key).set({ key, title, short, cardTitle: title, kind, order });
	}

	// Викладачі
	const roster = [];
	for (const t of TEACHERS) {
		const active = t.active !== false;
		await db.collection('teachers').doc(t.id).set({
			id: t.id,
			displayName: t.displayName,
			shortName: t.shortName,
			subjects: t.subjects,
			active,
			hasPin: true,
			profileConfirmedAt: t.confirmed ? Timestamp.now() : null,
			createdAt: Timestamp.now(),
			updatedAt: Timestamp.now()
		});
		const salt = randomBytes(16).toString('base64');
		await db.collection('teacherAuth').doc(t.id).set({
			pin: t.pin,
			pinHash: hashPin(t.pin, salt),
			pinSalt: salt,
			pinSetAt: Timestamp.now(),
			sv: 1,
			active
		});
		if (active) roster.push({ id: t.id, name: t.displayName });
	}
	await db.collection('public').doc('loginRoster').set({ updatedAt: Timestamp.now(), teachers: roster });

	// Призначення
	const assignments = [
		['test-master-t', `${YEAR}_6Т-18`, 'acting', 'active'],
		['test-master-t', `${YEAR}_6Т-18`, 'stageSpeech', 'active'],
		['test-dance', `${YEAR}_6Т-18`, 'dance', 'active'],
		['test-vocal', `${YEAR}_6Т-18`, 'vocal', 'pending'],
		['test-speech', `${YEAR}_6Т-18`, 'slot:indSpeech', 'active'],
		['test-master-e', `${YEAR}_2Е-1`, 'acting', 'active'],
		['test-master-e', `${YEAR}_2Е-1`, 'fairyTale', 'active'],
		['test-dance', `${YEAR}_2Е-1`, 'dance', 'active']
	];
	for (const [tid, gid, sk, status] of assignments) {
		await db.collection('assignments').doc(`${tid}_${gid}_${sk}`).set({
			teacherId: tid,
			groupId: gid,
			yearId: YEAR,
			subjectKey: sk,
			kind: sk.startsWith('slot:') ? 'slot' : 'subject',
			status,
			createdBy: status === 'pending' ? 'teacher' : 'admin',
			createdAt: Timestamp.now()
		});
	}

	// Групи, учні, клітинки
	for (const g of GROUPS) {
		const groupReaders = g.id.includes('6Т-18')
			? ['test-master-t', 'test-dance', 'test-vocal', 'test-speech']
			: ['test-master-e', 'test-dance'];
		const studentCount = 6;
		await db.collection('groups').doc(g.id).set({ ...g, studentCount, readers: groupReaders });

		for (let i = 1; i <= studentCount; i += 1) {
			const sid = `${g.code.replace(/[^A-Za-z0-9]/g, 'x')}_s${i}`;
			const displayName = `Тестовий Учень ${i} (${g.code})`;
			await db.collection('students').doc(sid).set({ id: sid, last: 'Тестовий', first: `Учень ${i}`, createdAt: Timestamp.now() });
			await db.collection('enrollments').doc(`${YEAR}_${sid}`).set({
				yearId: YEAR,
				studentId: sid,
				groupId: g.id,
				no: i,
				displayName,
				status: 'active',
				slotsConfirmedNone: false,
				readers: groupReaders
			});
			for (const s of g.subjects) {
				const writers = assignments
					.filter(([tid, gid, sk]) => gid === g.id && sk === s.key && tid !== 'test-disabled')
					.map(([tid]) => tid);
				const readers = [...new Set([...writers, ...g.masterTeacherIds])];
				const cellId = `${YEAR}_${sid}_${s.key}`;
				const prefilled = i <= 2;
				await db.collection('cells').doc(cellId).set({
					id: cellId,
					yearId: YEAR,
					groupId: g.id,
					studentId: sid,
					subjectKey: s.key,
					kind: 'subject',
					lessonsPerWeek: s.lessonsPerWeek,
					readers,
					writers,
					s1: prefilled
						? {
								na: false,
								att: { src: 'percent', percent: 94, t: 1000 },
								work: { src: 'percent', percent: 90, t: 1000 },
								result: { state: 'num', value: 10, inputsCount: 2, rawGrade: 10 }
							}
						: null,
					s2: null,
					final: { year: null },
					tv: 'v1',
					calcV: 1,
					updatedAt: Timestamp.now(),
					updatedBy: 'seed'
				});
			}
		}
	}

	console.log(`Seeded ${PROJECT} emulator: ${TEACHERS.length} teachers, ${GROUPS.length} groups.`);

	// Прогрів потрібен лише e2e: у ручному перегляді він тримав сайт закритим кілька хвилин.
	if (process.env.RATINGS_SEED_SKIP_WARMUP !== '1') await warmUpFunctions();
	// Лише на прохання локального перегляду: у CI вхідні дані в лог не друкуються.
	if (process.env.RATINGS_SEED_SHOW_LOGINS === '1') printTestLogins();
}

function printTestLogins() {
	console.log('\nТестові входи (лише емулятор):');
	console.log(`  Адмін: ${ADMIN_EMAIL}  пароль: ${ADMIN_PASSWORD}`);
	for (const t of TEACHERS.filter((x) => x.active !== false)) {
		console.log(`  ${t.displayName}: PIN ${t.pin}`);
	}
}

/**
 * Хост емулятора Functions. `emulators:exec` не виставляє `FUNCTIONS_EMULATOR_HOST`, тож
 * без запасного шляху прогрів мовчки не виконувався (REVIEW-4 R4-02) — порт беремо з
 * конфігу емуляторів відповідного проєкту.
 */
function functionsHost() {
	if (process.env.FUNCTIONS_EMULATOR_HOST) return process.env.FUNCTIONS_EMULATOR_HOST;
	const file = PROJECT === 'demo-ratings-test' ? 'firebase.ratings.test.json' : 'firebase.ratings.json';
	try {
		const cfg = JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'));
		const port = cfg?.emulators?.functions?.port;
		return port ? `127.0.0.1:${port}` : null;
	} catch {
		return null;
	}
}

/** Імена всіх callable-функцій з `functions/src/index.ts` (без запланованих). */
function callableNames() {
	const src = readFileSync(new URL('../../functions/src/index.ts', import.meta.url), 'utf8');
	const names = [];
	for (const m of src.matchAll(/export\s*\{([^}]*)\}\s*from\s*'\.\/callable\//g)) {
		for (const n of m[1].split(',')) {
			const name = n.trim();
			if (name) names.push(name);
		}
	}
	return names;
}

/**
 * Прогрів ВСІХ callable-функцій. Перший виклик кожної функції в новому емуляторі коштує
 * багато секунд (запуск воркера + завантаження бандлу): у e2e перші тести з `chromium`
 * йшли 19–22 с проти 2–4 с на наступних проходах і на повільній машині впиралися в
 * `expect`-таймаут 15 с (REVIEW-4 R4-02). Запит без авторизації відхиляється до будь-яких
 * записів, тож побічних ефектів у даних немає; `loginWithPin` отримує неіснуючого викладача.
 */
async function warmUpFunctions() {
	const host = functionsHost();
	if (!host) {
		console.warn('Прогрів Functions пропущено: не знайдено хост емулятора.');
		return;
	}
	const names = callableNames();
	let ok = 0;
	let failed = 0;
	const queue = [...names];
	const worker = async () => {
		for (let name = queue.shift(); name; name = queue.shift()) {
			const data = name === 'loginWithPin' ? { teacherId: '__warmup__', pin: '000000', deviceId: 'warmup' } : {};
			try {
				await fetch(`http://${host}/${PROJECT}/europe-central2/${name}`, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ data }),
					signal: AbortSignal.timeout(90_000)
				});
				ok += 1;
			} catch {
				failed += 1;
			}
		}
	};
	await Promise.all(Array.from({ length: 4 }, worker));
	console.log(`Прогрів Functions (${host}): ${ok} з ${names.length} callable відповіли, ${failed} без відповіді.`);
}

seed().catch((err) => {
	console.error(err);
	process.exit(1);
});
