import { spawnSync } from 'node:child_process';

const fsPort = process.env.RATINGS_EMU_FS_PORT ?? '8284';
const authPort = process.env.RATINGS_EMU_AUTH_PORT ?? '9296';
const fnPort = process.env.RATINGS_EMU_FN_PORT ?? '5201';
const projectId = process.env.RATINGS_TEST_PROJECT ?? 'demo-ratings-test';

const { status } = spawnSync('npm', ['run', 'build'], {
	stdio: 'inherit',
	shell: process.platform === 'win32',
	env: {
		...process.env,
		RATINGS_E2E_EMULATORS: '1',
		RATINGS_EMU_FS_PORT: fsPort,
		RATINGS_EMU_AUTH_PORT: authPort,
		RATINGS_EMU_FN_PORT: fnPort,
		VITE_RATINGS_EMULATOR: '1',
		VITE_RATINGS_PROJECT_ID: projectId,
		VITE_RATINGS_EMU_FS_PORT: fsPort,
		VITE_RATINGS_EMU_AUTH_PORT: authPort,
		VITE_RATINGS_EMU_FN_PORT: fnPort,
		BUDGET_SOFT: '1'
	}
});
process.exit(status ?? 1);
