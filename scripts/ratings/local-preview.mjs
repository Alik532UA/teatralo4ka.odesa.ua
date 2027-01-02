/**
 * Локальний перегляд рейтингів одним запуском (`Рейтинги.cmd`):
 * емулятори → вигадані дані → dev-сервер → браузер.
 *
 * Дані живуть лише в пам'яті емулятора: кожен запуск починається з чистого засіву.
 * Бойової бази цей сценарій не торкається — проєкт `demo-ratings` існує тільки локально.
 */
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import net from 'node:net';

const CONFIG = 'firebase.ratings.json';
const PROJECT = 'demo-ratings';
/** Власний порт: 5173 часто зайнятий dev-сервером іншого проєкту. */
const SITE_PORT = 5190;
const ADMIN_PATH = '/ratings/admin/';
const SITE = `http://localhost:${SITE_PORT}`;

const shell = process.platform === 'win32';
const { emulators } = JSON.parse(readFileSync(CONFIG, 'utf8'));

function isPortOpen(port, host) {
	return new Promise((resolve) => {
		const sock = net.createConnection({ port, host });
		const done = (open) => {
			sock.destroy();
			resolve(open);
		};
		sock.setTimeout(500);
		sock.once('connect', () => done(true));
		sock.once('timeout', () => done(false));
		sock.once('error', () => done(false));
	});
}

/** Vite слухає `localhost`, а це на різних машинах то IPv4, то IPv6. */
async function isBusy(port) {
	const states = await Promise.all(['127.0.0.1', '::1'].map((host) => isPortOpen(port, host)));
	return states.includes(true);
}

/**
 * Закрите хрестиком вікно лишає Java-емулятор бази, і порт 8184 зайнятий.
 * Зупиняємо лише сироту нашого проєкту: батьківського процесу вже немає,
 * тож вручну запущений `emulators:ratings` не зачепить.
 */
function stopOrphanedDatabase() {
	if (process.platform !== 'win32') return;
	const script = [
		"Get-CimInstance Win32_Process -Filter 'name=''java.exe'''",
		`Where-Object { $_.CommandLine -match 'cloud-firestore-emulator.*--project_id ${PROJECT} ' -and -not (Get-Process -Id $_.ParentProcessId -ErrorAction SilentlyContinue) }`,
		'ForEach-Object { Stop-Process -Id $_.ProcessId -Force; Start-Sleep 2 }'
	].join(' | ');
	spawnSync('powershell', ['-NoProfile', '-Command', script], { stdio: 'inherit' });
}

function run(command, args, env = {}) {
	const { status } = spawnSync(command, args, {
		stdio: 'inherit',
		shell: shell && command === 'npm',
		env: { ...process.env, ...env }
	});
	if (status !== 0) process.exit(status ?? 1);
}

/** Другий подвійний натиск: усе вже працює — досить відкрити сторінку. */
async function openIfRunning() {
	if (!(await isBusy(SITE_PORT))) return false;
	console.log(`Уже запущено: ${SITE}${ADMIN_PATH}`);
	if (shell) spawnSync('cmd', ['/c', 'start', '', `${SITE}${ADMIN_PATH}`]);
	return true;
}

async function outer() {
	if (await openIfRunning()) return;

	stopOrphanedDatabase();

	const busy = [];
	for (const { port } of Object.values(emulators)) {
		if (port && (await isBusy(port))) busy.push(port);
	}
	if (busy.length > 0) {
		console.error(`Порти емулятора зайняті: ${busy.join(', ')}.`);
		console.error('Закрийте попереднє вікно з емулятором (або перезавантажте комп’ютер) і запустіть ще раз.');
		process.exit(1);
	}

	console.log('Збираю серверні функції...');
	run('npm', ['run', 'build:ratings:functions']);

	console.log('Запускаю емулятор, це близько хвилини (найперший раз довше).');
	run(process.execPath, [
		'scripts/firebase-cli.mjs',
		'emulators:exec',
		'--config',
		CONFIG,
		'--project',
		PROJECT,
		'--only',
		'firestore,auth,functions',
		'--ui',
		'node scripts/ratings/local-preview.mjs --session'
	]);
}

/** Виконується всередині `emulators:exec`: емулятори вже підняті. */
function session() {
	if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
		console.error('Емулятор не знайдено: запускайте через Рейтинги.cmd.');
		process.exit(1);
	}
	run(process.execPath, ['scripts/ratings/seed-emulator.mjs'], {
		GCLOUD_PROJECT: PROJECT,
		RATINGS_SEED_SHOW_LOGINS: '1',
		RATINGS_SEED_SKIP_WARMUP: '1'
	});

	console.log(`\nАдмінка:    ${SITE}${ADMIN_PATH}`);
	console.log(`Викладач:   ${SITE}/ratings/`);
	if (emulators.ui?.port) console.log(`База даних: http://127.0.0.1:${emulators.ui.port}/`);
	console.log('Перша дія кожного виду на сайті чекає кілька секунд, далі швидко.');
	console.log('Щоб зупинити, натисніть Ctrl+C або закрийте це вікно.\n');

	const dev = spawn(
		`npm run dev -- --port ${SITE_PORT} --strictPort --clearScreen false --open ${ADMIN_PATH}`,
		{ stdio: 'inherit', shell: true, env: { ...process.env, RATINGS_E2E_EMULATORS: '1' } }
	);
	dev.on('exit', (code) => process.exit(code ?? 0));
}

if (process.argv.includes('--session')) session();
else await outer();
