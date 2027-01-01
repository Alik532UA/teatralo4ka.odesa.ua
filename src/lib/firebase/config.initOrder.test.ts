import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteApp, getApps, initializeApp } from 'firebase/app';

async function cleanupApps() {
	await Promise.all(getApps().map((a) => deleteApp(a).catch(() => undefined)));
}

describe('R3-10: Firebase [DEFAULT] and named ratings app init order', () => {
	afterEach(async () => {
		vi.resetModules();
		await cleanupApps();
	});

	it('creates [DEFAULT] for promo-web-hub even when named app "ratings" initializes first', async () => {
		initializeApp(
			{
				apiKey: 'demo-key',
				authDomain: 'demo-ratings.firebaseapp.com',
				projectId: 'demo-ratings',
				appId: '1:0:web:0'
			},
			'ratings'
		);
		expect(getApps().map((a) => a.name)).toEqual(['ratings']);

		const cfg = await import('./config');
		const def = getApps().find((a) => a.name === '[DEFAULT]');
		const rt = getApps().find((a) => a.name === 'ratings');
		expect(def).toBeDefined();
		expect(def?.options.projectId).toBe('promo-web-hub');
		expect(rt?.options.projectId).toBe('demo-ratings');
		expect(cfg.db.app.name).toBe('[DEFAULT]');
		expect(cfg.auth.app.name).toBe('[DEFAULT]');
	});

	it('reuses existing [DEFAULT] when initialized before named app "ratings"', async () => {
		const cfg = await import('./config');
		initializeApp(
			{
				apiKey: 'demo-key',
				authDomain: 'demo-ratings.firebaseapp.com',
				projectId: 'demo-ratings',
				appId: '1:0:web:0'
			},
			'ratings'
		);
		expect(getApps().map((a) => a.name).sort()).toEqual(['[DEFAULT]', 'ratings']);
		expect(cfg.db.app.options.projectId).toBe('promo-web-hub');
	});
});
