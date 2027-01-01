import { spawn } from 'node:child_process';

const child = spawn('npm', ['run', 'dev'], {
	stdio: 'inherit',
	shell: process.platform === 'win32',
	env: {
		...process.env,
		RATINGS_E2E_EMULATORS: '1'
	}
});
child.on('exit', (code) => process.exit(code ?? 0));
