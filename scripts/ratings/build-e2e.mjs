import { spawnSync } from 'node:child_process';

const { status } = spawnSync('npm', ['run', 'build'], {
	stdio: 'inherit',
	shell: process.platform === 'win32',
	env: {
		...process.env,
		RATINGS_E2E_EMULATORS: '1',
		BUDGET_SOFT: '1'
	}
});
process.exit(status ?? 1);
