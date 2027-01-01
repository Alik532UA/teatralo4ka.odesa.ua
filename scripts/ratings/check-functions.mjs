/**
 * Перевірка правил безпеки для `package.json` → `check:ratings:functions`.
 * Тестує РЕАЛЬНІ функції `pin.ts`, `auth.ts` (backoff, IP-парсинг, safe doc IDs),
 * а також статичні інваріанти безпеки для всіх `functions/src/**` (SEC-06…12).
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
	computeBackoffSec,
	extractClientIp,
	isSafeDocId,
	sameSemesterResult
} from '../../functions/src/lib/security.ts';
import {
	cardsSettingsPatchSchema,
	groupUpsertSchema,
	safeDocIdSchema,
	teacherPatchSchema,
	uiSettingsPatchSchema,
	yearSettingsPatchSchema
} from '../../functions/src/lib/adminSchemas.ts';
import {
	dummyPinCheck,
	generatePin,
	generateSalt,
	hashIp,
	hashPin,
	isValidPinFormat,
	normalizePin,
	verifyPin
} from '../../functions/src/lib/pin.ts';

const PEPPER = 'test-pepper-only-for-unit-verification';

function collectTs(dir) {
	const out = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) out.push(...collectTs(full));
		else if (entry.name.endsWith('.ts')) out.push(full);
	}
	return out;
}

// 1. PIN format & generator
for (let i = 0; i < 50; i += 1) {
	const pin = generatePin();
	assert.equal(pin.length, 6);
	assert.equal(isValidPinFormat(pin), true);
	assert.equal(/[IO01]/.test(pin), false, 'PIN must exclude I, O, 0, 1');
}
assert.equal(normalizePin('ab-cd 23'), 'ABCD23');
assert.equal(isValidPinFormat('ABC01O'), false);

// 2. scrypt (N=32768) + HMAC + timingSafeEqual
const salt = generateSalt();
const pin = 'AB23CD';
const start = Date.now();
const hash = hashPin(pin, salt, PEPPER);
const elapsed = Date.now() - start;
assert.equal(verifyPin(pin, salt, hash, PEPPER), true);
assert.equal(verifyPin('ab-23 cd', salt, hash, PEPPER), true);
assert.equal(verifyPin('ZZZZZZ', salt, hash, PEPPER), false);
assert.equal(verifyPin(pin, salt, hash, 'wrong-pepper'), false);
assert.ok(hash !== pin && !hash.includes(pin));

// 3. Dummy check runs without throwing (SEC-07)
dummyPinCheck('ABCDEF', PEPPER);

// 4. IP extraction & hashing (rightmost x-forwarded-for proxy entry)
assert.equal(extractClientIp({ ip: '198.51.100.10' }), '198.51.100.10');
assert.equal(
	extractClientIp({ headers: { 'x-forwarded-for': '203.0.113.1, 198.51.100.9' } }),
	'198.51.100.9'
);
assert.equal(extractClientIp({}), 'unknown');
const ipH = hashIp('203.0.113.42', PEPPER);
assert.equal(ipH.length, 16);
assert.equal(ipH.includes('203'), false);

// 5. isSafeDocId rejects path injection & reserved Firestore IDs
assert.equal(isSafeDocId('t_valid-1'), true);
for (const bad of ['', '   ', 'a/b', 'a\\b', '.', '..', '__reserved__', 'x'.repeat(121)]) {
	assert.equal(isSafeDocId(bad), false, `Expected isSafeDocId=false for ${JSON.stringify(bad)}`);
}

// 5b. Admin Zod schemas reject unexpected keys & unsafe IDs
assert.equal(safeDocIdSchema.safeParse('2026-2027_6Т-18').success, true);
assert.equal(safeDocIdSchema.safeParse('bad/id').success, false);
assert.equal(groupUpsertSchema.safeParse({ id: '2026-2027_3Т-5', kind: 'T' }).success, true);
assert.equal(groupUpsertSchema.safeParse({ id: 'g1', unexpected: true }).success, false);
assert.equal(teacherPatchSchema.safeParse({ displayName: 'Тестовий Викладач', active: true }).success, true);
assert.equal(teacherPatchSchema.safeParse({ role: 'admin' }).success, false);
assert.equal(yearSettingsPatchSchema.safeParse({ naThreshold: 4 }).success, true);
assert.equal(yearSettingsPatchSchema.safeParse({ naThreshold: 13 }).success, false);
assert.equal(cardsSettingsPatchSchema.safeParse({ director: 'Ім’я ПРІЗВИЩЕ', includeNA: false }).success, true);
assert.equal(uiSettingsPatchSchema.safeParse({ otherSubjects: 'hidden' }).success, true);
assert.equal(uiSettingsPatchSchema.safeParse({ otherSubjects: 'invalid' }).success, false);

// 6. Real computeBackoffSec matches 04 §3.1 (1, 2, 4, 8, ..., 900s)
assert.equal(computeBackoffSec(0), 0);
const seq = Array.from({ length: 12 }, (_, idx) => computeBackoffSec(idx + 1));
assert.deepEqual(seq, [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 900, 900]);

// 7. Static security scan across ALL functions/src/**/*.ts
const files = collectTs('functions/src');
assert.ok(files.length >= 9, 'expected functions/src files');
for (const file of files) {
	const src = readFileSync(file, 'utf8');
	assert.equal(/console\.log\s*\(/.test(src), false, `no console.log in ${file}`);
	assert.equal(/writeAudit\([^)]*\bpin\s*:/i.test(src), false, `never audit plaintext pin in ${file}`);
	assert.equal(/\bany\b/.test(src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/'[^']*'|"[^"]*"/g, '')), false, `no bare any in ${file}`);
}

// 8. Ensure scrypt N=32768, atomic ops/{opId} check, and complete backup collections
const pinSrc = readFileSync('functions/src/lib/pin.ts', 'utf8');
assert.match(pinSrc, /N:\s*32768/, 'scrypt N must match spec (32768)');
const teacherSrc = readFileSync('functions/src/callable/teacher.ts', 'utf8');
assert.match(teacherSrc, /existingActor\s*!==\s*actorKey/, 'applyChanges must verify opId actor ownership');
assert.match(teacherSrc, /naUpdatedAt/, 'applyChanges must enforce LWW on na');
assert.match(teacherSrc, /export const listGroupCodes/, 'listGroupCodes callable must exist');
const backupSrc = readFileSync('functions/src/scheduled/backup.ts', 'utf8');
const restoreSrc = readFileSync('functions/src/lib/backupRestore.ts', 'utf8');
const combinedBackupSrc = `${backupSrc}\n${restoreSrc}`;
for (const col of ['years', 'settings', 'subjects', 'teachers', 'students', 'groups', 'enrollments', 'assignments', 'slotStatus', 'cells', 'conflicts']) {
	assert.match(restoreSrc, new RegExp(`'${col}'`), `backupRestore.ts must include ${col}`);
}
assert.equal(/'teacherAuth'/.test(combinedBackupSrc.replace(/\/\/.*$/gm, '')), false, 'backup must NOT dump teacherAuth hashes');

// 9. Parity & regression invariants across seed and admin functions
const seedSrc = readFileSync('scripts/ratings/seed-emulator.mjs', 'utf8');
assert.match(seedSrc, /N:\s*32768/, 'seed-emulator.mjs scrypt N must match pin.ts (32768)');
const adminSrc = readFileSync('functions/src/callable/admin.ts', 'utf8');
assert.match(adminSrc, /sameSemesterResult/, 'adminRecalculate must compare results semantically');
assert.equal(
	sameSemesterResult(
		{ state: 'num', value: 10, inputsCount: 2, rawGrade: 10 },
		{ inputsCount: 2, rawGrade: 10, state: 'num', value: 10 }
	),
	true,
	'sameSemesterResult must ignore Firestore field ordering'
);
assert.equal(
	sameSemesterResult(
		{ state: 'num', value: 10, inputsCount: 2, rawGrade: 10 },
		{ state: 'num', value: 9, inputsCount: 2, rawGrade: 9 }
	),
	false
);
assert.match(adminSrc, /already-exists/, 'adminSetTeacher create mode must reject duplicate teacherId');
assert.match(adminSrc, /ref\.create\(/, 'adminSetTeacher create mode must use atomic ref.create');
assert.match(adminSrc, /groupRef\.create\(/, 'adminManageGroup create mode must use atomic groupRef.create');
assert.match(adminSrc, /conflict\.state\s*!==\s*'open'/, 'adminResolveConflict must guard open state');
assert.match(adminSrc, /runTransaction[\s\S]*slotStatus/, 'adminResolveConflict must run in a transaction');
assert.match(adminSrc, /prevFinalYear !== nextFinal\.year/, 'adminRecalculate must detect stale final year values');
assert.match(teacherSrc, /existingState === 'rejected'/, 'claimSlot must reject re-claiming a rejected slot');

// 10. CSV formula injection guard in AdminTeachers.svelte
const teachersUiSrc = readFileSync('src/lib/ratings/admin/AdminTeachers.svelte', 'utf8');
assert.match(teachersUiSrc, /csvCell/, 'AdminTeachers CSV export must neutralize formula prefixes');
assert.match(teachersUiSrc, /\\uFEFF/, 'AdminTeachers CSV export must include UTF-8 BOM');

// 11. Outbox and PDF safety invariants
const flushSrc = readFileSync('src/lib/ratings/outbox/flush.ts', 'utf8');
assert.match(flushSrc, /rec\.opId\s*=\s*undefined/, 'retryRejected must clear opId to avoid replaying cached rejection');
assert.match(flushSrc, /if\s*\(!latest\s*\|\|\s*latest\.seq\s*!==\s*r\.seq\)/, 'flushNow must not resurrect discarded records');
const renderSrc = readFileSync('src/lib/ratings/cards/render.ts', 'utf8');
assert.match(renderSrc, /assetsPromise\s*=\s*null/, 'render.ts must clear failed assetsPromise for retry');
const zipSrc = readFileSync('src/lib/ratings/cards/zip.ts', 'utf8');
assert.match(zipSrc, /URL\.revokeObjectURL\(url\)/, 'openBlobPreview must revoke object URLs');

// 12. Verify CSP in kit.config.js does NOT use wildcard *.cloudfunctions.net (F-09)
const kitSrc = readFileSync('kit.config.js', 'utf8');
assert.equal(kitSrc.includes('*.cloudfunctions.net'), false, 'kit.config.js must not allow wildcard *.cloudfunctions.net');

console.log(`ALL ratings functions static/unit checks passed (${files.length} files scanned, scrypt+HMAC ~${elapsed}ms).`);
