import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getStorageKey } from '#lib/config/storage';
import target from '../firebase/ratings-target.json' with { type: 'json' };

// Фасад сховища працює лише в браузері; у заглушці `$app/env` браузера немає.
vi.mock('$app/env', () => ({ browser: true }));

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

describe('перемикач бази в dev', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
		sessionStorage.clear();
	});

	async function loadWithChoice(hostname: string, dev: boolean) {
		vi.stubEnv('DEV', dev);
		sessionStorage.setItem(getStorageKey('ratings-backend'), 'live');
		return loadConfig(hostname);
	}

	it('вибір «справжня база» веде на бойовий проєкт і має власну чергу оцінок', async () => {
		const config = await loadWithChoice('localhost', true);

		expect(config.isRatingsEmulatorMode()).toBe(false);
		expect(config.RATINGS_FIREBASE_CONFIG.projectId).toBe(target.projectId);
		expect(config.ratingsOutboxName()).toBe('ratings-outbox-live');
	});

	it('у продакшн-збірці на localhost вибір нічого не важить', async () => {
		const config = await loadWithChoice('localhost', false);

		expect(config.canSwitchRatingsBackend()).toBe(false);
		expect(config.RATINGS_FIREBASE_CONFIG.projectId.startsWith('demo-')).toBe(true);
		expect(config.ratingsOutboxName()).toBe('ratings-outbox');
	});

	it('E2E-прапорець сильніший за вибір', async () => {
		vi.stubEnv('VITE_RATINGS_EMULATOR', '1');
		const config = await loadWithChoice('localhost', true);

		expect(config.isRatingsEmulatorMode()).toBe(true);
	});
});
