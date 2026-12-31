/**
 * Запускає `npm run build:ratings:functions`, піднімає емулятори Auth+Firestore+Functions,
 * виконує `scripts/ratings/test-functions.mjs` і перевіряє ПОВНИЙ лог емулятора (SEC-12):
 * жоден використаний чи виданий PIN не повинен потрапити в stdout/stderr функцій.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const PINS_FILE = '.temp/ratings-test-pins.json';
mkdirSync('.temp', { recursive: true });
rmSync(PINS_FILE, { force: true });

const build = spawnSync('npm', ['run', 'build:ratings:functions'], {
	stdio: 'inherit',
	shell: process.platform === 'win32'
});
if (build.status !== 0) process.exit(build.status ?? 1);

const res = spawnSync(
	process.execPath,
	[
		'scripts/firebase-cli.mjs',
		'emulators:exec',
		'--config',
		'firebase.ratings.json',
		'--project',
		'demo-ratings',
		'--only',
		'firestore,auth,functions',
		'npx tsx scripts/ratings/test-functions.mjs'
	],
	{
		encoding: 'utf8',
		maxBuffer: 20 * 1024 * 1024,
		env: { ...process.env, RATINGS_TEST_PINS_FILE: PINS_FILE }
	}
);

const combinedLog = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
process.stdout.write(res.stdout ?? '');
process.stderr.write(res.stderr ?? '');

let pins = [];
if (existsSync(PINS_FILE)) {
	try {
		pins = JSON.parse(readFileSync(PINS_FILE, 'utf8'));
	} finally {
		rmSync(PINS_FILE, { force: true });
	}
}

if (res.status !== 0) process.exit(res.status ?? 1);

assert.ok(Array.isArray(pins) && pins.length >= 5, 'SEC-12: expected list of tested PINs');
for (const pin of pins) {
	assert.equal(combinedLog.includes(pin), false, `SEC-12 FAIL: PIN leaked into emulator logs: ${pin}`);
}
console.log(`PASS SEC-12 (logs): 0 plaintext PINs found across ${combinedLog.length} chars of emulator logs (${pins.length} PINs checked).`);
