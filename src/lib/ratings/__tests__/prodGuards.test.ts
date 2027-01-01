import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const tempDirs: string[] = [];

function makeTempDir(): string {
	const dir = mkdtempSync(join(tmpdir(), 'ratings-prod-guards-'));
	tempDirs.push(dir);
	return dir;
}

function runNode(args: string[], envOverrides: Record<string, string | undefined> = {}) {
	const env: NodeJS.ProcessEnv = { ...process.env };
	for (const [k, v] of Object.entries(envOverrides)) {
		if (v === undefined) delete env[k];
		else env[k] = v;
	}
	return spawnSync(process.execPath, args, { encoding: 'utf8', env });
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir) rmSync(dir, { recursive: true, force: true });
	}
});

describe('R3-14: check-prod-target.mjs (A-21)', () => {
	it('exits with code 1 for demo-* project when RATINGS_REQUIRE_PROD=1', () => {
		const dir = makeTempDir();
		const targetFile = join(dir, 'target.json');
		writeFileSync(targetFile, JSON.stringify({ projectId: 'demo-ratings', region: 'europe-central2' }));

		const res = runNode(['scripts/ratings/check-prod-target.mjs'], {
			RATINGS_REQUIRE_PROD: '1',
			RATINGS_TARGET_PATH: targetFile
		});
		expect(res.status).toBe(1);
		expect(res.stderr).toContain('demo-ratings');
		expect(res.stderr).toContain('RATINGS_REQUIRE_PROD=1');
	});

	it('exits with code 0 and warns for demo-* project when RATINGS_REQUIRE_PROD is unset', () => {
		const dir = makeTempDir();
		const targetFile = join(dir, 'target.json');
		writeFileSync(targetFile, JSON.stringify({ projectId: 'demo-ratings', region: 'europe-central2' }));

		const res = runNode(['scripts/ratings/check-prod-target.mjs'], {
			RATINGS_REQUIRE_PROD: undefined,
			RATINGS_TARGET_PATH: targetFile
		});
		expect(res.status).toBe(0);
		expect(res.stderr).toContain('demo-ratings');
	});

	it('exits with code 0 for non-demo project when RATINGS_REQUIRE_PROD=1', () => {
		const dir = makeTempDir();
		const targetFile = join(dir, 'target.json');
		writeFileSync(targetFile, JSON.stringify({ projectId: 'otsh-ratings-prod', region: 'europe-central2' }));

		const res = runNode(['scripts/ratings/check-prod-target.mjs'], {
			RATINGS_REQUIRE_PROD: '1',
			RATINGS_TARGET_PATH: targetFile
		});
		expect(res.status).toBe(0);
		expect(res.stdout).toContain('otsh-ratings-prod');
	});
});

describe('R3-15: production CSP excludes emulator hosts (A-22)', () => {
	it('kit.config.js omits 127.0.0.1 and localhost without RATINGS_E2E_EMULATORS', () => {
		const res = runNode(
			['--input-type=module', '-e', "import cfg from './kit.config.js'; console.log(JSON.stringify(cfg.csp.directives));"],
			{ RATINGS_E2E_EMULATORS: undefined }
		);
		expect(res.status).toBe(0);
		expect(res.stdout).not.toContain('127.0.0.1');
		expect(res.stdout).not.toContain('localhost');
	});

	it('kit.config.js includes emulator origins with RATINGS_E2E_EMULATORS=1', () => {
		const res = runNode(
			['--input-type=module', '-e', "import cfg from './kit.config.js'; console.log(JSON.stringify(cfg.csp.directives['connect-src']));"],
			{
				RATINGS_E2E_EMULATORS: '1',
				RATINGS_EMU_FS_PORT: '8284',
				RATINGS_EMU_AUTH_PORT: '9296',
				RATINGS_EMU_FN_PORT: '5201'
			}
		);
		expect(res.status).toBe(0);
		const connectSrc = JSON.parse(res.stdout) as string[];
		expect(connectSrc).toContain('http://127.0.0.1:8284');
		expect(connectSrc).toContain('http://localhost:8284');
		expect(connectSrc).toContain('http://127.0.0.1:9296');
		expect(connectSrc).toContain('http://localhost:9296');
		expect(connectSrc).toContain('http://127.0.0.1:5201');
		expect(connectSrc).toContain('http://localhost:5201');
	});

	it('check-prod-csp.mjs passes on clean CSP HTML and fails on emulator hosts', () => {
		const dir = makeTempDir();
		const cleanHtml = join(dir, 'clean.html');
		writeFileSync(
			cleanHtml,
			'<!doctype html><html><head><meta http-equiv="content-security-policy" content="default-src \'self\'; connect-src \'self\' https://*.googleapis.com"></head><body>ok</body></html>'
		);
		const dirtyHtml = join(dir, 'dirty.html');
		writeFileSync(
			dirtyHtml,
			'<!doctype html><html><head><meta http-equiv="content-security-policy" content="default-src \'self\'; connect-src \'self\' http://127.0.0.1:8184 http://localhost:5101"></head><body>bad</body></html>'
		);

		const okRes = runNode(['scripts/ratings/check-prod-csp.mjs'], {
			RATINGS_E2E_EMULATORS: undefined,
			RATINGS_CSP_HTML_PATH: cleanHtml
		});
		expect(okRes.status).toBe(0);

		const badRes = runNode(['scripts/ratings/check-prod-csp.mjs'], {
			RATINGS_E2E_EMULATORS: undefined,
			RATINGS_CSP_HTML_PATH: dirtyHtml
		});
		expect(badRes.status).toBe(1);
		expect(badRes.stderr).toContain('127.0.0.1');
		expect(badRes.stderr).toContain('localhost');
	});

	it('check-prod-csp.mjs fails when target HTML file is missing', () => {
		const dir = makeTempDir();
		const res = runNode(['scripts/ratings/check-prod-csp.mjs'], {
			RATINGS_E2E_EMULATORS: undefined,
			RATINGS_CSP_HTML_PATH: join(dir, 'missing.html')
		});
		expect(res.status).toBe(1);
	});
});
