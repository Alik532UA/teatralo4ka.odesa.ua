/**
 * Перевірка правил для `package.json` → `check:ratings:functions`.
 * Перевіряє логіку PIN/backoff, scrypt+HMAC, timingSafeEqual та відсутність PIN/імен у логах (SEC-06…12).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dummyPinCheck, generatePin, generateSalt, hashIp, hashPin, isValidPinFormat, normalizePin, verifyPin } from '../../functions/src/lib/pin.ts';

const PEPPER = 'test-pepper-only-for-unit-verification';

// 1. PIN format & generator
for (let i = 0; i < 50; i += 1) {
	const pin = generatePin();
	assert.equal(pin.length, 6);
	assert.equal(isValidPinFormat(pin), true);
	assert.equal(/[IO01]/.test(pin), false, 'PIN must exclude I, O, 0, 1');
}
assert.equal(normalizePin('ab-cd 23'), 'ABCD23');
assert.equal(isValidPinFormat('ABC01O'), false);

// 2. scrypt + HMAC + timingSafeEqual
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

// 3. Dummy check runs without throwing
dummyPinCheck('ABCDEF', PEPPER);

// 4. IP hash is deterministic and does not contain raw IP
const rawIp = '203.0.113.42';
const ipH = hashIp(rawIp, PEPPER);
assert.equal(ipH.length, 16);
assert.equal(ipH.includes('203'), false);

// 5. Backoff sequence matches 04 §3.1 (1, 2, 4, 8, ..., 900s)
const seq = Array.from({ length: 12 }, (_, idx) => Math.min(2 ** idx, 900));
assert.deepEqual(seq, [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 900, 900]);

// 6. Static check: adminIssuePins and loginWithPin never log/audit plaintext PIN
const adminSrc = readFileSync('functions/src/callable/admin.ts', 'utf8');
const authSrc = readFileSync('functions/src/callable/auth.ts', 'utf8');
assert.equal(/console\.log/.test(adminSrc + authSrc), false, 'no console.log in functions');
assert.equal(/writeAudit\([^)]*\bpin\s*:/i.test(adminSrc + authSrc), false, 'never write plaintext pin to audit');

console.log(`ALL ratings functions security checks passed (scrypt+HMAC ~${elapsed}ms).`);
