/**
 * Запускає `npm run build:ratings:functions`, перевіряє, що тестові порти вільні,
 * піднімає ізольовані емулятори (`firebase.ratings.test.json`, `demo-ratings-test`),
 * виконує `scripts/ratings/test-functions.mjs`, коректно гасить дерево процесів
 * і перевіряє ПОВНИЙ лог емулятора (SEC-12): жоден PIN не потрапив у stdout/stderr.
 */
import assert from 'node:assert/strict';
import { execSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import net from 'node:net';

const CONFIG_PATH = process.env.RATINGS_TEST_FIREBASE_CONFIG ?? 'firebase.ratings.test.json';
const PROJECT = process.env.RATINGS_TEST_PROJECT ?? 'demo-ratings-test';
const FS_PORT = Number(process.env.RATINGS_EMU_FS_PORT ?? 8284);
const AUTH_PORT = Number(process.env.RATINGS_EMU_AUTH_PORT ?? 9296);
const FN_PORT = Number(process.env.RATINGS_EMU_FN_PORT ?? 5201);
const PORTS = [FS_PORT, AUTH_PORT, FN_PORT];

const PINS_FILE = '.temp/ratings-test-pins.json';
mkdirSync('.temp', { recursive: true });
rmSync(PINS_FILE, { force: true });

function isPortOpen(port, host = '127.0.0.1') {
	return new Promise((resolve) => {
		const sock = net.createConnection({ port, host });
		const done = (open) => {
			sock.destroy();
			resolve(open);
		};
		sock.setTimeout(350);
		sock.once('connect', () => done(true));
		sock.once('timeout', () => done(false));
		sock.once('error', () => done(false));
	});
}

async function waitPortsClosed(ports, timeoutMs = 15_000) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const states = await Promise.all(ports.map((p) => isPortOpen(p)));
		if (states.every((open) => !open)) return true;
		await new Promise((r) => setTimeout(r, 300));
	}
	return false;
}

const busyPorts = [];
for (const p of PORTS) {
	if (await isPortOpen(p)) busyPorts.push(p);
}
if (busyPorts.length > 0) {
	console.error(`REFUSED: тестові порти зайняті (${busyPorts.join(', ')}). Зупиніть паралельний прогін перед запуском.`);
	process.exit(1);
}

const build = spawnSync('npm', ['run', 'build:ratings:functions'], {
	stdio: 'inherit',
	shell: process.platform === 'win32'
});
if (build.status !== 0) process.exit(build.status ?? 1);

let combinedStdout = '';
let combinedStderr = '';
let exitCode;

const child = spawn(
	process.execPath,
	[
		'scripts/firebase-cli.mjs',
		'emulators:exec',
		'--config',
		CONFIG_PATH,
		'--project',
		PROJECT,
		'--only',
		'firestore,auth,functions',
		'npx tsx scripts/ratings/test-functions.mjs'
	],
	{
		env: {
			...process.env,
			GCLOUD_PROJECT: PROJECT,
			RATINGS_TEST_PINS_FILE: PINS_FILE,
			FIRESTORE_EMULATOR_HOST: `127.0.0.1:${FS_PORT}`,
			FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${AUTH_PORT}`,
			FUNCTIONS_EMULATOR_HOST: `127.0.0.1:${FN_PORT}`
		}
	}
);

child.stdout.on('data', (chunk) => {
	const s = chunk.toString('utf8');
	combinedStdout += s;
	process.stdout.write(s);
});
child.stderr.on('data', (chunk) => {
	const s = chunk.toString('utf8');
	combinedStderr += s;
	process.stderr.write(s);
});

try {
	exitCode = await new Promise((resolve) => {
		child.on('exit', (code) => resolve(code ?? 1));
	});
} finally {
	if (child.pid && !(await waitPortsClosed(PORTS, 4_000))) {
		if (process.platform === 'win32') {
			try {
				execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
			} catch {
				// Процес уже завершився
			}
		} else {
			try {
				child.kill('SIGKILL');
			} catch {
				// Процес уже завершився
			}
		}
		await waitPortsClosed(PORTS, 10_000);
	}
}

const combinedLog = `${combinedStdout}\n${combinedStderr}`;

let pins = [];
if (existsSync(PINS_FILE)) {
	try {
		pins = JSON.parse(readFileSync(PINS_FILE, 'utf8'));
	} finally {
		rmSync(PINS_FILE, { force: true });
	}
}

if (exitCode !== 0) process.exit(exitCode);

assert.ok(Array.isArray(pins) && pins.length >= 5, 'SEC-12: expected list of tested PINs');
for (const pin of pins) {
	assert.equal(new RegExp(`(?<!\\d)${pin}(?!\\d)`).test(combinedLog), false, `SEC-12 FAIL: PIN leaked into emulator logs: ${pin}`);
}
console.log(`PASS SEC-12 (logs): 0 plaintext PINs found across ${combinedLog.length} chars of emulator logs (${pins.length} PINs checked).`);
