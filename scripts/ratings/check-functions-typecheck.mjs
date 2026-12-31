import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

if (!existsSync('functions/node_modules')) {
	console.error(
		'❌ Залежності Cloud Functions не встановлені.\n' +
			'   Спершу виконайте: npm ci --prefix functions'
	);
	process.exit(1);
}

const { status } = spawnSync('npm', ['--prefix', 'functions', 'run', 'typecheck'], {
	stdio: 'inherit',
	shell: process.platform === 'win32'
});
process.exit(status ?? 1);
