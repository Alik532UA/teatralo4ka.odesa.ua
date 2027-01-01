import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import target from '../firebase/ratings-target.json' with { type: 'json' };

async function loadConfig(hostname: string) {
	vi.resetModules();
	vi.stubGlobal('window', { location: { hostname } });
	return import('../firebase/ratingsConfig.ts');
}

describe('конфіг Firebase рейтингів (D-22)', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	it('на бойовому хості веде в проєкт із ratings-target.json і той самий, що alias у .firebaserc', async () => {
		const { RATINGS_FIREBASE_CONFIG } = await loadConfig('teatralo4ka.odesa.ua');
		const rc = JSON.parse(readFileSync('.firebaserc', 'utf8'));

		expect(RATINGS_FIREBASE_CONFIG.projectId).toBe(target.projectId);
		expect(rc.projects.ratings).toBe(target.projectId);
		expect(RATINGS_FIREBASE_CONFIG.authDomain).toBe(`${target.projectId}.firebaseapp.com`);
		expect(RATINGS_FIREBASE_CONFIG.apiKey).not.toContain('Demo');
		expect(RATINGS_FIREBASE_CONFIG.appId).not.toContain(':000000000000:');
		expect(RATINGS_FIREBASE_CONFIG.projectId).not.toBe('promo-web-hub');
	});

	it.each(['localhost', '127.0.0.1'])('на %s працює лише з demo-проєктом', async (hostname) => {
		const { RATINGS_FIREBASE_CONFIG } = await loadConfig(hostname);

		expect(RATINGS_FIREBASE_CONFIG.projectId.startsWith('demo-')).toBe(true);
		expect(RATINGS_FIREBASE_CONFIG.apiKey).toContain('Demo');
	});
});
