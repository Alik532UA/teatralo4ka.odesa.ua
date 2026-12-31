import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const outFile = resolve(root, 'functions/lib/index.js');

mkdirSync(dirname(outFile), { recursive: true });

await esbuild.build({
	entryPoints: [resolve(root, 'functions/src/index.ts')],
	bundle: true,
	platform: 'node',
	target: 'node22',
	format: 'cjs',
	outfile: outFile,
	sourcemap: true,
	external: ['firebase-admin', 'firebase-admin/*', 'firebase-functions', 'firebase-functions/*'],
	alias: {
		'#lib': resolve(root, 'src/lib')
	},
	logLevel: 'info'
});

console.log(`Built Cloud Functions bundle -> ${outFile}`);
