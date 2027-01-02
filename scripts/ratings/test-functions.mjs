/**
 * Інтеграційні та безпекові тести Cloud Functions проти живих емуляторів
 * (Auth + Firestore + Functions, проєкт `demo-ratings`).
 *
 * Покриває SEC-05…SEC-12, SEC-14, SEC-15, F-02 (Zod v4 runtime), F-03, F-04 (LWW clock clamp),
 * F-07 (claimSlot membership & pending scope), F-11 (audit in transaction).
 *
 * Запуск:
 *   npm run test:ratings:functions
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { buildBackupPayload } from '../../functions/src/scheduled/backup.ts';
import { restoreBackupPayload } from '../../functions/src/lib/backupRestore.ts';
import { generateSalt, hashPin, isValidPinFormat } from '../../functions/src/lib/pin.ts';
import { computeBackoffSec } from '../../functions/src/lib/security.ts';

const PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-ratings-test';
const REGION = 'europe-central2';
const FN_HOST = process.env.FUNCTIONS_EMULATOR_HOST ?? '127.0.0.1:5201';
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8284';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9296';
const PEPPER = process.env.PIN_PEPPER ?? 'emulator-only-local-pepper-do-not-use-in-prod';

if (!PROJECT.startsWith('demo-')) {
	console.error(`REFUSED: test-functions.mjs працює лише з demo-* проєктами (отримано ${PROJECT}).`);
	process.exit(1);
}

if (getApps().length === 0) {
	initializeApp({ projectId: PROJECT });
}
const db = getFirestore();
const auth = getAuth();

async function callCallable(name, data, idToken = null) {
	const res = await fetch(`http://${FN_HOST}/${PROJECT}/${REGION}/${name}`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
		},
		body: JSON.stringify({ data })
	});
	const body = await res.json();
	if (!res.ok || body.error) {
		const err = body.error ?? { status: String(res.status), message: 'Unknown error' };
		return { ok: false, httpStatus: res.status, status: err.status, message: err.message, details: err.details };
	}
	return { ok: true, httpStatus: res.status, result: body.result };
}

async function exchangeCustomToken(customToken) {
	const res = await fetch(
		`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=emulator`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token: customToken, returnSecureToken: true })
		}
	);
	assert.equal(res.ok, true, `signInWithCustomToken failed: ${res.status}`);
	return (await res.json()).idToken;
}

async function signInPassword(email, password) {
	const res = await fetch(
		`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email, password, returnSecureToken: true })
		}
	);
	assert.equal(res.ok, true, `signInWithPassword failed: ${res.status}`);
	return (await res.json()).idToken;
}

async function fsReadStatus(docPath, idToken) {
	const res = await fetch(`http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/${docPath}`, {
		headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
	});
	return res.status;
}

async function seedTestData() {
	const year = '2026-2027';
	try {
		await auth.getUserByEmail('admin@demo.test');
	} catch {
		const u = await auth.createUser({ email: 'admin@demo.test', password: 'EmulatorAdminPassword123!' });
		await auth.setCustomUserClaims(u.uid, { role: 'admin' });
	}

	await db.collection('years').doc(year).set({
		id: year,
		status: 'active',
		semesters: {
			'1': { start: '2026-09-01', end: '2026-12-31', frozen: false, deadline: null },
			'2': { start: '2027-01-10', end: '2027-05-31', frozen: false, deadline: null }
		},
		naThreshold: 4,
		tablesVersion: 'v1',
		calcVersion: 1,
		ui: { otherSubjects: 'hidden' }
	});

	const teachers = [
		{ id: 't_master', name: 'Тест Майстер', pin: '739123', active: true, subjects: ['acting', 'indSpeech'] },
		{ id: 't_subj', name: 'Тест Предмет', pin: '739134', active: true, subjects: ['dance', 'indSpeech'] },
		{ id: 't_subj2', name: 'Тест Претендент', pin: '739145', active: true, subjects: ['vocal', 'indSpeech'] },
		{ id: 't_other', name: 'Тест Інший', pin: '739156', active: true, subjects: ['acting'] },
		{ id: 't_disabled', name: 'Тест Вимкнений', pin: '739167', active: false, subjects: ['dance'] }
	];

	for (const t of teachers) {
		assert.equal(isValidPinFormat(t.pin), true, `invalid test PIN format for ${t.id}: ${t.pin}`);
		const salt = generateSalt();
		await db.collection('teachers').doc(t.id).set({
			id: t.id,
			displayName: t.name,
			shortName: t.name,
			subjects: t.subjects,
			active: t.active,
			hasPin: true,
			profileConfirmedAt: Timestamp.now()
		});
		await db.collection('teacherAuth').doc(t.id).set({
			pinHash: hashPin(t.pin, salt, PEPPER),
			pinSalt: salt,
			pinSetAt: Timestamp.now(),
			sv: 1,
			active: t.active
		});
	}

	const g1 = `${year}_6Т-18`;
	const g2 = `${year}_2Е-1`;
	await db.collection('groups').doc(g1).set({
		id: g1,
		yearId: year,
		code: '6Т-18',
		department: 'T',
		kind: 'T',
		masterTeacherIds: ['t_master'],
		subjects: [
			{ key: 'acting', lessonsPerWeek: 2, order: 10 },
			{ key: 'dance', lessonsPerWeek: 2, order: 20 },
			{ key: 'vocal', lessonsPerWeek: 1, order: 30 },
			{ key: 'stageSpeech', lessonsPerWeek: 1, order: 40 },
			{ key: 'stageMove', lessonsPerWeek: 1, order: 50 },
			{ key: 'choir', lessonsPerWeek: 1, order: 60 }
		],
		slots: { indSpeech: true, elective: true },
		studentCount: 15,
		readers: ['t_master', 't_subj', 't_subj2']
	});
	await db.collection('groups').doc(g2).set({
		id: g2,
		yearId: year,
		code: '2Е-1',
		department: 'E',
		kind: 'E',
		masterTeacherIds: ['t_other'],
		subjects: [{ key: 'acting', lessonsPerWeek: 2, order: 10 }],
		slots: { indSpeech: true, elective: true },
		studentCount: 1,
		readers: ['t_other']
	});

	await db.collection('assignments').doc(`t_master_${g1}_acting`).set({
		teacherId: 't_master',
		groupId: g1,
		yearId: year,
		subjectKey: 'acting',
		kind: 'subject',
		status: 'active',
		createdBy: 'admin'
	});
	await db.collection('assignments').doc(`t_subj_${g1}_dance`).set({
		teacherId: 't_subj',
		groupId: g1,
		yearId: year,
		subjectKey: 'dance',
		kind: 'subject',
		status: 'active',
		createdBy: 'admin'
	});
	await db.collection('assignments').doc(`t_subj2_${g1}_vocal`).set({
		teacherId: 't_subj2',
		groupId: g1,
		yearId: year,
		subjectKey: 'vocal',
		kind: 'subject',
		status: 'active',
		createdBy: 'admin'
	});

	const subjKeys6 = ['acting', 'dance', 'vocal', 'stageSpeech', 'stageMove', 'choir'];
	const writerOf = { acting: ['t_master'], dance: ['t_subj'], vocal: ['t_subj2'] };
	for (let i = 1; i <= 15; i += 1) {
		const sid = `g1_s${i}`;
		await db.collection('enrollments').doc(`${year}_${sid}`).set({
			yearId: year,
			studentId: sid,
			groupId: g1,
			no: i,
			displayName: `Тестовий Учень ${i}`,
			status: 'active',
			slotsConfirmedNone: false,
			readers: ['t_master', 't_subj', 't_subj2']
		});
		for (const sk of subjKeys6) {
			const writers = writerOf[sk] ?? [];
			const readers = [...new Set([...writers, 't_master'])];
			const cellId = `${year}_${sid}_${sk}`;
			await db.collection('cells').doc(cellId).set({
				id: cellId,
				yearId: year,
				groupId: g1,
				studentId: sid,
				subjectKey: sk,
				kind: 'subject',
				lessonsPerWeek: sk === 'acting' || sk === 'dance' ? 2 : 1,
				readers,
				writers,
				s1: null,
				s2: null,
				final: { year: null },
				tv: 'v1',
				calcV: 1
			});
		}
	}

	await db.collection('enrollments').doc(`${year}_g1_left`).set({
		yearId: year,
		studentId: 'g1_left',
		groupId: g1,
		no: 16,
		displayName: 'Тестовий Вибув',
		status: 'left',
		slotsConfirmedNone: false,
		readers: ['t_master', 't_subj']
	});

	// Клітинка rejected для SEC-09
	await db.collection('cells').doc(`${year}_g1_s1_indSpeech_rej`).set({
		id: `${year}_g1_s1_indSpeech_rej`,
		yearId: year,
		groupId: g1,
		studentId: 'g1_s1',
		subjectKey: 'indSpeech',
		kind: 'slot',
		slot: 'indSpeech',
		teacherId: 't_subj',
		slotState: 'rejected',
		lessonsPerWeek: 1,
		readers: ['t_subj', 't_master'],
		writers: ['t_subj'],
		s1: null,
		s2: null,
		final: { year: null },
		tv: 'v1',
		calcV: 1
	});

	// Група 2 — для тесту ізоляції F-07
	await db.collection('enrollments').doc(`${year}_g2_s1`).set({
		yearId: year,
		studentId: 'g2_s1',
		groupId: g2,
		no: 1,
		displayName: 'Тестовий Учень Г2',
		status: 'active',
		slotsConfirmedNone: false,
		readers: ['t_other']
	});

	// Очищення попередніх спроб
	for (const id of ['t_master', 't_subj', 't_subj2', 't_other', 't_disabled']) {
		await db.collection('loginAttempts').doc(id).delete();
	}
}

const usedPins = new Set(['739123', '739134', '739145', '739156', '739167']);
const passed = [];
const record = (name) => {
	passed.push(name);
	console.log(`PASS ${name}`);
};

async function assertEmptyEmulator() {
	if (process.env.RATINGS_ALLOW_NON_EMPTY_EMU === '1') return;
	for (const col of ['years', 'groups', 'teachers']) {
		const snap = await db.collection(col).limit(1).get();
		if (!snap.empty) {
			throw new Error(
				`REFUSED (R3-06): емулятор ${PROJECT} (${FS_HOST}) не порожній — знайдено документи в '${col}'. Запускайте тести на ізольованому порожньому емуляторі.`
			);
		}
	}
}

async function run() {
	await assertEmptyEmulator();
	await seedTestData();
	const adminToken = await signInPassword('admin@demo.test', 'EmulatorAdminPassword123!');

	// --- SEC-06 / SEC-07 / SEC-08: loginWithPin ---
	assert.deepEqual(
		Array.from({ length: 12 }, (_, i) => computeBackoffSec(i + 1)),
		[1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 900, 900]
	);

	const unknownRes = await callCallable('loginWithPin', { teacherId: 'nonexistent_xyz', pin: '739123', deviceId: 'dev1' });
	assert.equal(unknownRes.ok, false);
	assert.equal(unknownRes.status, 'PERMISSION_DENIED');
	assert.equal(unknownRes.message, 'Невірний PIN');
	assert.equal((await db.collection('loginAttempts').doc('nonexistent_xyz').get()).exists, false, 'unknown teacherId must NOT create loginAttempts doc');

	const disabledRes = await callCallable('loginWithPin', { teacherId: 't_disabled', pin: '739167', deviceId: 'dev1' });
	assert.equal(disabledRes.ok, false);
	assert.equal(disabledRes.status, 'PERMISSION_DENIED');
	assert.equal(disabledRes.message, 'Невірний PIN');

	const badFormatRes = await callCallable('loginWithPin', { teacherId: 't_subj', pin: '12345X', deviceId: 'dev1' });
	assert.equal(badFormatRes.ok, false);
	assert.equal(badFormatRes.status, 'PERMISSION_DENIED');

	const wrong1 = await callCallable('loginWithPin', { teacherId: 't_subj', pin: '111111', deviceId: 'dev1' });
	assert.equal(wrong1.ok, false);
	assert.equal(wrong1.status, 'PERMISSION_DENIED');
	assert.equal(wrong1.message, 'Невірний PIN');
	assert.equal(wrong1.details?.retryAfterMs, 1000);
	record('SEC-07: unknown/disabled/wrong-PIN identical response and no loginAttempts spam');

	// SEC-08: правильний PIN під час блокування відхиляється
	const duringLock = await callCallable('loginWithPin', { teacherId: 't_subj', pin: '739134', deviceId: 'dev2' });
	assert.equal(duringLock.ok, false);
	assert.equal(duringLock.status, 'RESOURCE_EXHAUSTED');
	record('SEC-08: valid PIN rejected during lockout across devices');

	// Перевірка росту backoff (2s → 4s)
	await db.collection('loginAttempts').doc('t_subj').update({ lockedUntil: Timestamp.fromMillis(Date.now() - 1000) });
	const wrong2 = await callCallable('loginWithPin', { teacherId: 't_subj', pin: '111111', deviceId: 'dev2' });
	assert.equal(wrong2.details?.retryAfterMs, 2000);
	await db.collection('loginAttempts').doc('t_subj').update({ lockedUntil: Timestamp.fromMillis(Date.now() - 1000) });
	const wrong3 = await callCallable('loginWithPin', { teacherId: 't_subj', pin: '111111', deviceId: 'dev3' });
	assert.equal(wrong3.details?.retryAfterMs, 4000);
	await db.collection('loginAttempts').doc('t_subj').update({ lockedUntil: Timestamp.fromMillis(Date.now() - 1000) });
	const subjLogin = await callCallable('loginWithPin', { teacherId: 't_subj', pin: '739134', deviceId: 'dev1' });
	assert.equal(subjLogin.ok, true);
	const afterOkAtt = (await db.collection('loginAttempts').doc('t_subj').get()).data();
	assert.equal(afterOkAtt?.fails, 0);
	record('SEC-06: exponential backoff 1s -> 2s -> 4s and reset on success');

	const masterLogin = await callCallable('loginWithPin', { teacherId: 't_master', pin: '739123', deviceId: 'dev1' });
	assert.equal(masterLogin.ok, true);
	const subj2Login = await callCallable('loginWithPin', { teacherId: 't_subj2', pin: '739145', deviceId: 'dev1' });
	assert.equal(subj2Login.ok, true);
	const otherLogin = await callCallable('loginWithPin', { teacherId: 't_other', pin: '739156', deviceId: 'dev1' });
	assert.equal(otherLogin.ok, true);

	const masterToken = await exchangeCustomToken(masterLogin.result.token);
	const subjToken = await exchangeCustomToken(subjLogin.result.token);
	const subj2Token = await exchangeCustomToken(subj2Login.result.token);
	const otherToken = await exchangeCustomToken(otherLogin.result.token);

	// --- SEC-09 + F-04 + F-11: applyChanges ---
	const cellAct = '2026-2027_g1_s1_acting';
	const cellDance = '2026-2027_g1_s1_dance';
	const op1 = `op-golden-${Date.now()}`;
	const now = Date.now();
	const goldenRes = await callCallable(
		'applyChanges',
		{
			opId: op1,
			changes: [
				{ cellId: cellAct, sem: 1, field: 'att', value: { kind: 'num', src: 'percent', percent: 94 }, t: now },
				{ cellId: cellAct, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 90 }, t: now }
			]
		},
		masterToken
	);
	assert.equal(goldenRes.ok, true);
	assert.equal(goldenRes.result.results[1].status, 'ok');
	assert.equal(goldenRes.result.results[1].value.value, 10, '94% att (11) + 90% work (10) @ 2 lpw -> 10');

	// F-11: audit у тій самій транзакції
	const auditForOp1 = await db.collection('audit').where('opId', '==', op1).where('action', '==', 'cell.change').get();
	assert.equal(auditForOp1.size, 1, 'audit entry must exist atomically after applyChanges');
	record('F-11: applyChanges writes audit entry inside the same transaction');

	// Ідемпотентний повтор з тим самим opId
	const replayRes = await callCallable(
		'applyChanges',
		{
			opId: op1,
			changes: [{ cellId: cellAct, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 50 }, t: now + 10 }]
		},
		masterToken
	);
	assert.equal(replayRes.ok, true);
	assert.equal(replayRes.result.results[1].value.value, 10, 'replayed opId must return cached response');
	assert.equal((await db.collection('audit').where('opId', '==', op1).get()).size, 1, 'replayed opId must not duplicate audit');

	// Чужий opId
	const stolenOp = await callCallable(
		'applyChanges',
		{ opId: op1, changes: [{ cellId: cellDance, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 90 }, t: now }] },
		subjToken
	);
	assert.equal(stolenOp.ok, false);
	assert.equal(stolenOp.status, 'PERMISSION_DENIED');

	// LWW stale
	const staleRes = await callCallable(
		'applyChanges',
		{ opId: `op-stale-${Date.now()}`, changes: [{ cellId: cellAct, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 20 }, t: now - 10000 }] },
		masterToken
	);
	assert.equal(staleRes.result.results[0].status, 'stale');

	// F-04: клієнтський годинник на добу вперед не блокує інші пристрої
	const futureOp = `op-future-${Date.now()}`;
	const futureRes = await callCallable(
		'applyChanges',
		{
			opId: futureOp,
			changes: [{ cellId: cellAct, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 85 }, t: now + 24 * 60 * 60 * 1000 }]
		},
		masterToken
	);
	assert.equal(futureRes.result.results[0].status, 'ok');
	const futureAudit = (await db.collection('audit').where('opId', '==', futureOp).get()).docs[0].data();
	assert.equal(futureAudit.after[0].clockClamped, true, 'future timestamp must be flagged as clockClamped');
	// Час не зсуваємо в майбутнє: інакше наступні записи з `Date.now()` стають «stale»,
	// якщо тест біжить швидше за зсув (так впав CI: 'stale' !== 'ok' у перевірці frozen).
	const afterFutureRes = await callCallable(
		'applyChanges',
		{
			opId: `op-after-future-${Date.now()}`,
			changes: [{ cellId: cellAct, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 95 }, t: Date.now() }]
		},
		masterToken
	);
	assert.equal(afterFutureRes.result.results[0].status, 'ok', 'subsequent edit must NOT be blocked as stale after future clock clamp');
	record('F-04: future client timestamp clamped to server time and audited');

	// Не-writer + відхилений слот + невалідна колонка
	const badCellRes = await callCallable(
		'applyChanges',
		{
			opId: `op-bad-${Date.now()}`,
			changes: [
				{ cellId: cellDance, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 90 }, t: Date.now() },
				{ cellId: '2026-2027_g1_s1_indSpeech_rej', sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 90 }, t: Date.now() },
				{ cellId: cellAct, sem: 1, field: 'beh', value: { kind: 'num', src: 'grade', grade: 10 }, t: Date.now() }
			]
		},
		masterToken
	);
	assert.equal(badCellRes.result.results[0].status, 'forbidden');
	assert.equal(badCellRes.result.results[1].status, 'forbidden');
	assert.equal(badCellRes.result.results[2].status, 'invalid');

	// Frozen для викладача, дозволено адміну
	await callCallable('adminFreezeSemester', { yearId: '2026-2027', semester: 1, frozen: true }, adminToken);
	const frozenTeacher = await callCallable(
		'applyChanges',
		{ opId: `op-frz-t-${Date.now()}`, changes: [{ cellId: cellAct, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 70 }, t: Date.now() }] },
		masterToken
	);
	assert.equal(frozenTeacher.result.results[0].status, 'frozen');
	const frozenAdmin = await callCallable(
		'applyChanges',
		{ opId: `op-frz-a-${Date.now()}`, changes: [{ cellId: cellAct, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 70 }, t: Date.now() }] },
		adminToken
	);
	assert.equal(frozenAdmin.result.results[0].status, 'ok');
	await callCallable('adminFreezeSemester', { yearId: '2026-2027', semester: 1, frozen: false }, adminToken);
	record('SEC-09: applyChanges golden vector, idempotency, foreign opId, LWW, non-writer, rejected slot, invalid field, frozen');

	// SEC-14: перевищення ліміту пакета (26 > 25)
	const overBatch = await callCallable(
		'applyChanges',
		{
			opId: `op-over-${Date.now()}`,
			changes: Array.from({ length: 26 }, (_, i) => ({
				cellId: `2026-2027_g1_s${(i % 15) + 1}_acting`,
				sem: 1,
				field: 'work',
				value: { kind: 'num', src: 'percent', percent: 80 },
				t: Date.now()
			}))
		},
		masterToken
	);
	assert.equal(overBatch.ok, false);
	assert.equal(overBatch.status, 'INVALID_ARGUMENT');
	const overGroups = await callCallable(
		'setMyGroups',
		{
			yearId: '2026-2027',
			selections: Array.from({ length: 201 }, () => ({ groupId: '2026-2027_6Т-18', subjectKey: 'acting' }))
		},
		masterToken
	);
	assert.equal(overGroups.ok, false);
	assert.equal(overGroups.status, 'INVALID_ARGUMENT');
	record('SEC-14: batch cap (25) and selections cap (200) enforced');

	// --- F-07 + SEC-10 + multi-claimant conflict ---
	const unauthSlot = await callCallable('claimSlot', { studentId: 'g1_s2', slot: 'indSpeech', yearId: '2026-2027' }, otherToken);
	assert.equal(unauthSlot.ok, false);
	assert.equal(unauthSlot.status, 'PERMISSION_DENIED');
	const leftSlot = await callCallable('claimSlot', { studentId: 'g1_left', slot: 'indSpeech', yearId: '2026-2027' }, masterToken);
	assert.equal(leftSlot.ok, false);
	assert.equal(leftSlot.status, 'FAILED_PRECONDITION');

	const claim1 = await callCallable('claimSlot', { studentId: 'g1_s2', slot: 'indSpeech', yearId: '2026-2027' }, masterToken);
	assert.equal(claim1.ok, true);
	assert.equal(claim1.result.slotState, 'active');
	assert.equal(claim1.result.conflict, false);
	const claim1Repeat = await callCallable('claimSlot', { studentId: 'g1_s2', slot: 'indSpeech', yearId: '2026-2027' }, masterToken);
	assert.equal(claim1Repeat.result.slotState, 'active');

	const claim2 = await callCallable('claimSlot', { studentId: 'g1_s2', slot: 'indSpeech', yearId: '2026-2027' }, subjToken);
	assert.equal(claim2.result.slotState, 'pending');
	assert.equal(claim2.result.conflict, true);
	const claim3 = await callCallable('claimSlot', { studentId: 'g1_s2', slot: 'indSpeech', yearId: '2026-2027' }, subj2Token);
	assert.equal(claim3.result.slotState, 'pending');
	assert.equal(claim3.result.conflict, true);

	// SEC-10: другий претендент НЕ читає клітинку першого, але бачить slotStatus
	assert.equal(await fsReadStatus(`cells/${claim1.result.cellId}`, subjToken), 403);
	assert.equal(await fsReadStatus('slotStatus/2026-2027_g1_s2_indSpeech', subjToken), 200);

	// Multi-claimant reject keeps conflict OPEN
	const partialReject = await callCallable(
		'adminResolveConflict',
		{ conflictId: '2026-2027_g1_s2_indSpeech', decision: 'reject', targetTeacherId: 't_subj' },
		adminToken
	);
	assert.equal(partialReject.ok, true);
	assert.equal(partialReject.result.state, 'open', 'rejecting 1 of 3 claimants must keep conflict open');

	// Rejected claimant cannot re-claim
	const reclaimRej = await callCallable('claimSlot', { studentId: 'g1_s2', slot: 'indSpeech', yearId: '2026-2027' }, subjToken);
	assert.equal(reclaimRej.ok, false);
	assert.equal(reclaimRej.status, 'FAILED_PRECONDITION');

	// Finalize conflict (keepActive)
	const finalResolve = await callCallable(
		'adminResolveConflict',
		{ conflictId: '2026-2027_g1_s2_indSpeech', decision: 'keepActive' },
		adminToken
	);
	assert.equal(finalResolve.ok, true);
	assert.equal(finalResolve.result.state, 'resolved');

	// Pending claim does NOT grant group.readers to an unaffiliated teacher
	await db.collection('assignments').doc('t_other_2026-2027_6Т-18_slot:elective').set({
		teacherId: 't_other',
		groupId: '2026-2027_6Т-18',
		yearId: '2026-2027',
		subjectKey: 'slot:elective',
		kind: 'slot',
		status: 'pending',
		createdBy: 'teacher'
	});
	const slotE1 = await callCallable('claimSlot', { studentId: 'g1_s3', slot: 'elective', yearId: '2026-2027' }, masterToken);
	assert.equal(slotE1.result.slotState, 'active');
	const slotE2 = await callCallable('claimSlot', { studentId: 'g1_s3', slot: 'elective', yearId: '2026-2027' }, otherToken);
	assert.equal(slotE2.result.slotState, 'pending');
	const g1Readers = (await db.collection('groups').doc('2026-2027_6Т-18').get()).data()?.readers ?? [];
	assert.equal(g1Readers.includes('t_other'), false, 'pending slot claim must NOT grant full group read access');
	record('F-07 & SEC-10: claimSlot membership, pending scope, rejected guard, multi-claimant conflict');

	// --- F-02: runtime Zod v4 validation via live adminManageGroup ---
	const grpOk = await callCallable(
		'adminManageGroup',
		{ create: true, group: { id: '2026-2027_9T-1', yearId: '2026-2027', code: '9Т-1', kind: 'T', department: 'T' } },
		adminToken
	);
	assert.equal(grpOk.ok, true);
	const grpDup = await callCallable(
		'adminManageGroup',
		{ create: true, group: { id: '2026-2027_9T-1', yearId: '2026-2027', code: '9Т-1', kind: 'T' } },
		adminToken
	);
	assert.equal(grpDup.ok, false);
	assert.equal(grpDup.status, 'ALREADY_EXISTS');
	const grpBad = await callCallable(
		'adminManageGroup',
		{ group: { id: '2026-2027_9T-1', unexpectedField: true } },
		adminToken
	);
	assert.equal(grpBad.ok, false);
	assert.equal(grpBad.status, 'INVALID_ARGUMENT');
	record('F-02: zod v4 groupUpsertSchema works at runtime in bundled Cloud Functions');

	// --- SEC-11: ALL exported admin* functions reject teacher token ---
	const indexSrc = readFileSync('functions/src/index.ts', 'utf8');
	const adminFns = [...indexSrc.matchAll(/\b(admin[A-Z][A-Za-z0-9]*)\b/g)].map((m) => m[1]);
	assert.ok(adminFns.length >= 12, 'expected all admin* exports');
	for (const fn of [...new Set(adminFns)]) {
		const res = await callCallable(fn, {}, masterToken);
		assert.equal(res.ok, false, `${fn} MUST reject teacher`);
		assert.equal(res.status, 'PERMISSION_DENIED', `${fn} expected PERMISSION_DENIED, got ${res.status}`);
	}
	record(`SEC-11: all ${new Set(adminFns).size} exported admin* functions reject teacher token`);

	// --- SEC-05: sv++ immediately invalidates old token in Firestore rules ---
	assert.equal(await fsReadStatus('cells/2026-2027_g1_s1_dance', subjToken), 200);
	const issuedRes = await callCallable('adminIssuePins', { teacherIds: ['t_subj'] }, adminToken);
	assert.equal(issuedRes.ok, true);
	const newPin = issuedRes.result.issued[0].pin;
	assert.equal(isValidPinFormat(newPin), true);
	usedPins.add(newPin);
	assert.equal(await fsReadStatus('cells/2026-2027_g1_s1_dance', subjToken), 403, 'old token must fail immediately after sv++');
	record('SEC-05: adminIssuePins increments sv and invalidates old token immediately');

	const pinsRes = await callCallable('adminGetPins', {}, adminToken);
	assert.equal(pinsRes.ok, true);
	assert.equal(pinsRes.result.pins.t_subj, newPin);
	assert.equal(await fsReadStatus('teacherAuth/t_subj', adminToken), 403, 'PIN is readable only through the callable');
	record('D-24: adminGetPins returns the current PIN, direct reads of teacherAuth stay denied');

	// --- R3-01: adminRecalculate requires frozen semester + matching diffHash and preserves concurrent edits ---
	await db.collection('cells').doc(cellAct).update({
		s1: {
			na: false,
			att: { src: 'percent', percent: 94, t: Date.now() },
			work: { src: 'percent', percent: 90, t: Date.now() },
			result: { state: 'num', value: 1, inputsCount: 2, rawGrade: 1 } // навмисно хибний кеш для diff
		}
	});
	const preview1 = await callCallable('adminRecalculate', { yearId: '2026-2027', dryRun: true }, adminToken);
	assert.equal(preview1.ok, true);
	assert.ok(preview1.result.changedCount >= 1, 'expected at least 1 recalc diff');
	assert.ok(typeof preview1.result.diffHash === 'string' && preview1.result.diffHash.length >= 8);

	// Без expectedDiffHash — відмова
	const applyNoHash = await callCallable('adminRecalculate', { yearId: '2026-2027', dryRun: false }, adminToken);
	assert.equal(applyNoHash.ok, false);
	assert.equal(applyNoHash.status, 'FAILED_PRECONDITION');

	// Без заморожування — відмова
	const applyUnfrozen = await callCallable(
		'adminRecalculate',
		{ yearId: '2026-2027', dryRun: false, expectedDiffHash: preview1.result.diffHash },
		adminToken
	);
	assert.equal(applyUnfrozen.ok, false);
	assert.equal(applyUnfrozen.status, 'FAILED_PRECONDITION');

	// Паралельна правка через applyChanges ПІСЛЯ preview не затирається
	const concurrentEdit = await callCallable(
		'applyChanges',
		{
			opId: `op-r301-${Date.now()}`,
			changes: [{ cellId: cellAct, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 99 }, t: Date.now() + 5000 }]
		},
		adminToken
	);
	assert.equal(concurrentEdit.ok, true);
	await callCallable('adminFreezeSemester', { yearId: '2026-2027', semester: 1, frozen: true }, adminToken);
	const staleApply = await callCallable(
		'adminRecalculate',
		{ yearId: '2026-2027', dryRun: false, expectedDiffHash: preview1.result.diffHash },
		adminToken
	);
	assert.equal(staleApply.ok, false, 'stale diffHash must be rejected after concurrent applyChanges');
	const preservedWork = (await db.collection('cells').doc(cellAct).get()).data()?.s1?.work?.percent;
	assert.equal(preservedWork, 99, 'concurrent edit must NOT be overwritten');

	// Свіжий preview після заморожування + apply з правильним hash
	await db.collection('cells').doc(cellAct).update({ 's1.result.value': 2 });
	const preview2 = await callCallable('adminRecalculate', { yearId: '2026-2027', dryRun: true }, adminToken);
	const applyOk = await callCallable(
		'adminRecalculate',
		{ yearId: '2026-2027', dryRun: false, expectedDiffHash: preview2.result.diffHash },
		adminToken
	);
	assert.equal(applyOk.ok, true);
	assert.equal((await db.collection('cells').doc(cellAct).get()).data()?.s1?.work?.percent, 99);
	await callCallable('adminFreezeSemester', { yearId: '2026-2027', semester: 1, frozen: false }, adminToken);
	record('R3-01: adminRecalculate enforces frozen semester, diffHash guard, and preserves concurrent applyChanges');

	// --- R3-05: adminManageStudent creates subject cells + updates readers in 1 call; adminResolveConflict handles missing cell ---
	const stuRes = await callCallable(
		'adminManageStudent',
		{ yearId: '2026-2027', groupId: '2026-2027_6Т-18', studentId: 'g1_r305_new', last: 'Тест', first: 'Новачок', no: 99, status: 'active' },
		adminToken
	);
	assert.equal(stuRes.ok, true);
	assert.equal(stuRes.result.createdCells, 6, 'must create all 6 subject cells server-side');
	const newStuCell = await db.collection('cells').doc('2026-2027_g1_r305_new_acting').get();
	assert.equal(newStuCell.exists, true);
	assert.equal(newStuCell.data()?.readers?.includes('t_master'), true, 'recomputeGroupReaders must populate readers on new student cells');

	// Missing claimant cell in adminResolveConflict does NOT crash transaction
	const missConfId = '2026-2027_g1_miss_indSpeech';
	await db.collection('conflicts').doc(missConfId).set({
		id: missConfId,
		yearId: '2026-2027',
		groupId: '2026-2027_6Т-18',
		studentId: 'g1_s4',
		slot: 'indSpeech',
		state: 'open',
		claimants: [{ teacherId: 't_master', name: 'Тест Майстер', cellId: 'nonexistent_cell_r305', state: 'active' }]
	});
	const missRes = await callCallable('adminResolveConflict', { conflictId: missConfId, decision: 'keepActive' }, adminToken);
	assert.equal(missRes.ok, true);
	assert.deepEqual(missRes.result.missingCellIds, ['nonexistent_cell_r305']);
	record('R3-05: adminManageStudent creates cells + readers atomically; adminResolveConflict handles missing claimant cell');

	// --- R3-04: backup payload excludes teacherAuth and restore round-trip works ---
	const { payload, counts } = await buildBackupPayload(db);
	assert.equal('teacherAuth' in payload, false, 'teacherAuth must NEVER be included in backup payload');
	assert.ok((counts.cells ?? 0) > 0);
	const testDocRef = db.collection('subjects').doc('r304_restore_probe');
	await testDocRef.set({ key: 'r304_restore_probe', title: 'Probe', short: 'P', kind: 'group', order: 999 });
	const snapPayload = (await buildBackupPayload(db)).payload;
	await testDocRef.delete();
	assert.equal((await testDocRef.get()).exists, false);
	const restored = await restoreBackupPayload(db, snapPayload);
	assert.equal((await testDocRef.get()).exists, true);
	assert.ok((restored.restoredCounts.subjects ?? 0) >= 1);
	await testDocRef.delete();
	record('R3-04: backup excludes teacherAuth and restoreBackupPayload restores deleted docs cleanly');

	// --- R3-02: adminIssuePins handles 70 synthetic teachers within timeout and reports partial/skipped cleanly ---
	const synthIds = Array.from({ length: 70 }, (_, i) => `synth_t_${String(i + 1).padStart(2, '0')}`);
	const synthBatch = db.batch();
	for (const id of synthIds) {
		synthBatch.set(db.collection('teachers').doc(id), {
			id,
			displayName: `Синтетичний ${id}`,
			shortName: id,
			subjects: ['acting'],
			active: true,
			hasPin: false,
			profileConfirmedAt: Timestamp.now()
		});
	}
	await synthBatch.commit();
	const bulkStart = Date.now();
	const bulkRes = await callCallable('adminIssuePins', { teacherIds: [...synthIds, 'missing_teacher_xyz'] }, adminToken);
	const bulkMs = Date.now() - bulkStart;
	assert.equal(bulkRes.ok, true);
	assert.equal(bulkRes.result.issued.length, 70);
	assert.equal(bulkRes.result.failed.length, 0);
	assert.deepEqual(bulkRes.result.skipped, ['missing_teacher_xyz']);
	for (const item of bulkRes.result.issued) usedPins.add(item.pin);
	record(`R3-02: adminIssuePins issued 70 synthetic teachers + 1 skipped in ${bulkMs}ms`);

	// --- YEAR-01: the current year can only be one that exists ---
	const missingYear = await callCallable('adminUpdateSettings', { target: 'ui', patch: { currentYearId: '2099-2100' } }, adminToken);
	assert.equal(missingYear.status, 'NOT_FOUND');
	const setYear = await callCallable('adminUpdateSettings', { target: 'ui', patch: { currentYearId: '2026-2027' } }, adminToken);
	assert.equal(setYear.ok, true);
	assert.equal((await db.collection('settings').doc('ui').get()).data().currentYearId, '2026-2027');
	record('YEAR-01: currentYearId is saved only for an existing school year');

	// --- SEC-12: no plaintext PIN anywhere in audit ---
	const allAudit = await db.collection('audit').get();
	const auditBlob = JSON.stringify(allAudit.docs.map((d) => d.data()));
	for (const pin of usedPins) {
		assert.equal(new RegExp(`(?<!\\d)${pin}(?!\\d)`).test(auditBlob), false, `PIN leaked into audit collection: ${pin}`);
	}
	record(`SEC-12: 0 plaintext PINs found across ${allAudit.size} audit documents`);

	// Записуємо список перевірених PIN у тимчасовий файл (поза git) для SEC-12 перевірки повних логів емулятора.
	const pinsFile = process.env.RATINGS_TEST_PINS_FILE;
	if (pinsFile) {
		mkdirSync(dirname(pinsFile), { recursive: true });
		writeFileSync(pinsFile, JSON.stringify([...usedPins]), 'utf8');
	}

	// --- SEC-15 + R3-07: isolated cold-open read budget (15 students × 6 subjects, unique groupId) ---
	const isoGid = `2026-2027_SEC15-${Date.now()}`;
	const isoSubjs = ['acting', 'dance', 'vocal', 'stageSpeech', 'stageMove', 'choir'];
	const isoBatch = db.batch();
	isoBatch.set(db.collection('groups').doc(isoGid), {
		id: isoGid,
		yearId: '2026-2027',
		code: 'SEC15',
		kind: 'T',
		masterTeacherIds: ['t_master'],
		readers: ['t_master', 't_subj'],
		studentCount: 15
	});
	for (let i = 1; i <= 15; i += 1) {
		const sid = `sec15_s${i}`;
		isoBatch.set(db.collection('enrollments').doc(`2026-2027_${sid}`), {
			yearId: '2026-2027',
			studentId: sid,
			groupId: isoGid,
			no: i,
			status: 'active',
			readers: ['t_master', 't_subj']
		});
		for (const sk of isoSubjs) {
			const readers = sk === 'dance' ? ['t_subj', 't_master'] : ['t_master'];
			const cid = `2026-2027_${sid}_${sk}`;
			isoBatch.set(db.collection('cells').doc(cid), {
				id: cid,
				yearId: '2026-2027',
				groupId: isoGid,
				studentId: sid,
				subjectKey: sk,
				kind: 'subject',
				readers,
				writers: sk === 'dance' ? ['t_subj'] : ['t_master']
			});
		}
	}
	await isoBatch.commit();
	const subjEnrollSnap = await db.collection('enrollments').where('groupId', '==', isoGid).where('readers', 'array-contains', 't_subj').get();
	const subjCellsSnap = await db.collection('cells').where('groupId', '==', isoGid).where('readers', 'array-contains', 't_subj').get();
	const teacherColdReads = subjEnrollSnap.size + subjCellsSnap.size + 1;
	assert.ok(teacherColdReads <= 60, `teacher cold-open reads ${teacherColdReads} > 60`);

	const masterEnrollSnap = await db.collection('enrollments').where('groupId', '==', isoGid).where('readers', 'array-contains', 't_master').get();
	const masterCellsSnap = await db.collection('cells').where('groupId', '==', isoGid).where('readers', 'array-contains', 't_master').get();
	const masterColdReads = masterEnrollSnap.size + masterCellsSnap.size + 1;
	assert.ok(masterColdReads <= 140, `master cold-open reads ${masterColdReads} > 140`);
	record(`SEC-15: isolated cold-open read budget OK (teacher=${teacherColdReads}<=60, master=${masterColdReads}<=140)`);

	// --- IMP-01: adminImport — перегляд, запис, повтор без дублів, оцінки не чіпаються ---
	const impFile = {
		format: 'otsh-ratings-import',
		version: 1,
		yearId: '2026-2027',
		teachers: [{ id: 'imp_teacher', name: 'Імпортний Викладач Тестович', subjects: ['acting'] }],
		groups: [
			{
				code: '9Т',
				department: 'T',
				kind: 'T',
				subjects: [{ key: 'acting', lessonsPerWeek: 2 }],
				students: [{ name: 'Тестовий Перший' }, { name: 'Тестовий Другий' }]
			}
		],
		assignments: [{ teacher: 'imp_teacher', group: '9Т', subject: 'acting' }]
	};
	const impGroup = db.collection('groups').doc('2026-2027_9Т');
	const impPreview = await callCallable('adminImport', { file: impFile }, adminToken);
	assert.equal(impPreview.ok, true);
	assert.deepEqual(impPreview.result.errors, []);
	assert.equal(impPreview.result.summary.students.create, 2);
	assert.equal((await impGroup.get()).exists, false, 'preview must not write');
	const impStale = await callCallable('adminImport', { file: impFile, apply: true, planHash: 'stale' }, adminToken);
	assert.equal(impStale.status, 'FAILED_PRECONDITION');
	const impApply = await callCallable('adminImport', { file: impFile, apply: true, planHash: impPreview.result.hash }, adminToken);
	assert.equal(impApply.ok, true, impApply.message);
	assert.equal((await impGroup.get()).data().studentCount, 2);
	const impCells = await db.collection('cells').where('groupId', '==', impGroup.id).get();
	assert.equal(impCells.size, 2);
	await impCells.docs[0].ref.update({ s1: { att: 10 } });
	const impAgain = await callCallable('adminImport', { file: impFile }, adminToken);
	assert.equal(impAgain.result.summary.students.create, 0);
	assert.equal(impAgain.result.summary.assignments.create, 0);
	assert.equal(impAgain.result.summary.cells, 0);
	const impRepeat = await callCallable('adminImport', { file: impFile, apply: true, planHash: impAgain.result.hash }, adminToken);
	assert.equal(impRepeat.ok, true, impRepeat.message);
	assert.deepEqual((await impCells.docs[0].ref.get()).data().s1, { att: 10 });
	const impBad = await callCallable('adminImport', { file: { ...impFile, extra: 1 } }, adminToken);
	assert.ok(impBad.result.errors.length > 0);
	const impAudit = await db.collection('audit').where('action', '==', 'import.apply').get();
	assert.equal(JSON.stringify(impAudit.docs.map((d) => d.data())).includes('Тестовий'), false);
	record('IMP-01: adminImport previews, applies once, keeps grades and logs no student names');

	// --- IMP-02: призначення до першого PIN дають доступ після його видачі ---
	const beforePin = (await impGroup.get()).data().readers;
	assert.equal(beforePin.includes('imp_teacher'), false);
	const impPin = await callCallable('adminIssuePins', { teacherIds: ['imp_teacher'] }, adminToken);
	assert.equal(impPin.ok, true);
	assert.equal((await impGroup.get()).data().readers.includes('imp_teacher'), true);
	const afterPinCells = await db.collection('cells').where('groupId', '==', impGroup.id).get();
	assert.ok(afterPinCells.docs.every((d) => d.data().writers.includes('imp_teacher')));
	record('IMP-02: first PIN grants access for assignments made before it');

	console.log(`\nALL ${passed.length} Cloud Functions emulator integration tests passed.`);
}

run().catch((err) => {
	console.error(err);
	process.exit(1);
});
