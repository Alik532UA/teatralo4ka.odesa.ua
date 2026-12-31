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
import { generateSalt, hashPin, isValidPinFormat } from '../../functions/src/lib/pin.ts';
import { computeBackoffSec } from '../../functions/src/lib/security.ts';

const PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-ratings';
const REGION = 'europe-central2';
const FN_HOST = process.env.FUNCTIONS_EMULATOR_HOST ?? '127.0.0.1:5101';
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8184';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9196';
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
		{ id: 't_master', name: 'Тест Майстер', pin: 'MSTR23', active: true, subjects: ['acting', 'indSpeech'] },
		{ id: 't_subj', name: 'Тест Предмет', pin: 'SUBJ34', active: true, subjects: ['dance', 'indSpeech'] },
		{ id: 't_subj2', name: 'Тест Претендент', pin: 'PRTN45', active: true, subjects: ['vocal', 'indSpeech'] },
		{ id: 't_other', name: 'Тест Інший', pin: 'THRT56', active: true, subjects: ['acting'] },
		{ id: 't_disabled', name: 'Тест Вимкнений', pin: 'DSBL67', active: false, subjects: ['dance'] }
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

const usedPins = new Set(['MSTR23', 'SUBJ34', 'PRTN45', 'THRT56', 'DSBL67']);
const passed = [];
const record = (name) => {
	passed.push(name);
	console.log(`PASS ${name}`);
};

async function run() {
	await seedTestData();
	const adminToken = await signInPassword('admin@demo.test', 'EmulatorAdminPassword123!');

	// --- SEC-06 / SEC-07 / SEC-08: loginWithPin ---
	assert.deepEqual(
		Array.from({ length: 12 }, (_, i) => computeBackoffSec(i + 1)),
		[1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 900, 900]
	);

	const unknownRes = await callCallable('loginWithPin', { teacherId: 'nonexistent_xyz', pin: 'MSTR23', deviceId: 'dev1' });
	assert.equal(unknownRes.ok, false);
	assert.equal(unknownRes.status, 'PERMISSION_DENIED');
	assert.equal(unknownRes.message, 'Невірний PIN');
	assert.equal((await db.collection('loginAttempts').doc('nonexistent_xyz').get()).exists, false, 'unknown teacherId must NOT create loginAttempts doc');

	const disabledRes = await callCallable('loginWithPin', { teacherId: 't_disabled', pin: 'DSBL67', deviceId: 'dev1' });
	assert.equal(disabledRes.ok, false);
	assert.equal(disabledRes.status, 'PERMISSION_DENIED');
	assert.equal(disabledRes.message, 'Невірний PIN');

	const badFormatRes = await callCallable('loginWithPin', { teacherId: 't_subj', pin: 'WRONG0', deviceId: 'dev1' });
	assert.equal(badFormatRes.ok, false);
	assert.equal(badFormatRes.status, 'PERMISSION_DENIED');

	const wrong1 = await callCallable('loginWithPin', { teacherId: 't_subj', pin: 'WRNG23', deviceId: 'dev1' });
	assert.equal(wrong1.ok, false);
	assert.equal(wrong1.status, 'PERMISSION_DENIED');
	assert.equal(wrong1.message, 'Невірний PIN');
	assert.equal(wrong1.details?.retryAfterMs, 1000);
	record('SEC-07: unknown/disabled/wrong-PIN identical response and no loginAttempts spam');

	// SEC-08: правильний PIN під час блокування відхиляється
	const duringLock = await callCallable('loginWithPin', { teacherId: 't_subj', pin: 'SUBJ34', deviceId: 'dev2' });
	assert.equal(duringLock.ok, false);
	assert.equal(duringLock.status, 'RESOURCE_EXHAUSTED');
	record('SEC-08: valid PIN rejected during lockout across devices');

	// Перевірка росту backoff (2s → 4s)
	await db.collection('loginAttempts').doc('t_subj').update({ lockedUntil: Timestamp.fromMillis(Date.now() - 1000) });
	const wrong2 = await callCallable('loginWithPin', { teacherId: 't_subj', pin: 'WRNG23', deviceId: 'dev2' });
	assert.equal(wrong2.details?.retryAfterMs, 2000);
	await db.collection('loginAttempts').doc('t_subj').update({ lockedUntil: Timestamp.fromMillis(Date.now() - 1000) });
	const wrong3 = await callCallable('loginWithPin', { teacherId: 't_subj', pin: 'WRNG23', deviceId: 'dev3' });
	assert.equal(wrong3.details?.retryAfterMs, 4000);
	await db.collection('loginAttempts').doc('t_subj').update({ lockedUntil: Timestamp.fromMillis(Date.now() - 1000) });
	const subjLogin = await callCallable('loginWithPin', { teacherId: 't_subj', pin: 'SUBJ34', deviceId: 'dev1' });
	assert.equal(subjLogin.ok, true);
	const afterOkAtt = (await db.collection('loginAttempts').doc('t_subj').get()).data();
	assert.equal(afterOkAtt?.fails, 0);
	record('SEC-06: exponential backoff 1s -> 2s -> 4s and reset on success');

	const masterLogin = await callCallable('loginWithPin', { teacherId: 't_master', pin: 'MSTR23', deviceId: 'dev1' });
	assert.equal(masterLogin.ok, true);
	const subj2Login = await callCallable('loginWithPin', { teacherId: 't_subj2', pin: 'PRTN45', deviceId: 'dev1' });
	assert.equal(subj2Login.ok, true);
	const otherLogin = await callCallable('loginWithPin', { teacherId: 't_other', pin: 'THRT56', deviceId: 'dev1' });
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
	const afterFutureRes = await callCallable(
		'applyChanges',
		{
			opId: `op-after-future-${Date.now()}`,
			changes: [{ cellId: cellAct, sem: 1, field: 'work', value: { kind: 'num', src: 'percent', percent: 95 }, t: Date.now() + 2000 }]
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

	// --- SEC-12: no plaintext PIN anywhere in audit ---
	const allAudit = await db.collection('audit').get();
	const auditBlob = JSON.stringify(allAudit.docs.map((d) => d.data()));
	for (const pin of usedPins) {
		assert.equal(auditBlob.includes(pin), false, `PIN leaked into audit collection: ${pin}`);
	}
	record(`SEC-12: 0 plaintext PINs found across ${allAudit.size} audit documents`);

	// Записуємо список перевірених PIN у тимчасовий файл (поза git) для SEC-12 перевірки повних логів емулятора.
	const pinsFile = process.env.RATINGS_TEST_PINS_FILE;
	if (pinsFile) {
		mkdirSync(dirname(pinsFile), { recursive: true });
		writeFileSync(pinsFile, JSON.stringify([...usedPins]), 'utf8');
	}

	// --- SEC-15: cold-open read budget (15 students × 6 subjects) ---
	const subjEnrollSnap = await db.collection('enrollments').where('groupId', '==', '2026-2027_6Т-18').where('readers', 'array-contains', 't_subj').get();
	const subjCellsSnap = await db.collection('cells').where('groupId', '==', '2026-2027_6Т-18').where('readers', 'array-contains', 't_subj').get();
	const teacherColdReads = subjEnrollSnap.size + subjCellsSnap.size + 1; // +1 group doc
	assert.ok(teacherColdReads <= 60, `teacher cold-open reads ${teacherColdReads} > 60`);

	const masterEnrollSnap = await db.collection('enrollments').where('groupId', '==', '2026-2027_6Т-18').where('readers', 'array-contains', 't_master').get();
	const masterCellsSnap = await db.collection('cells').where('groupId', '==', '2026-2027_6Т-18').where('readers', 'array-contains', 't_master').get();
	const masterColdReads = masterEnrollSnap.size + masterCellsSnap.size + 1;
	assert.ok(masterColdReads <= 140, `master cold-open reads ${masterColdReads} > 140`);
	record(`SEC-15: cold-open read budget OK (teacher=${teacherColdReads}<=60, master=${masterColdReads}<=140)`);

	console.log(`\nALL ${passed.length} Cloud Functions emulator integration tests passed.`);
}

run().catch((err) => {
	console.error(err);
	process.exit(1);
});
