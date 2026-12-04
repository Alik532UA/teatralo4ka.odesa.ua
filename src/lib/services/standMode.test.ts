// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_PREFIX } from '../config/storage';

vi.mock('$app/env', () => ({ browser: true }));

function makeStorage(initial: Record<string, string> = {}): Storage {
	const store = new Map<string, string>(Object.entries(initial));
	return {
		get length() {
			return store.size;
		},
		clear: () => store.clear(),
		getItem: (k: string) => store.get(k) ?? null,
		key: (i: number) => [...store.keys()][i] ?? null,
		removeItem: (k: string) => {
			store.delete(k);
		},
		setItem: (k: string, v: string) => {
			store.set(k, v);
		}
	};
}

function stubViewport({ coarse, width }: { coarse: boolean; width: number }) {
	const matchMedia = vi.fn((query: string) => ({
		matches: query === '(pointer: coarse)' ? coarse : false,
		media: query,
		onchange: null,
		addListener: vi.fn(),
		removeListener: vi.fn(),
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		dispatchEvent: vi.fn()
	}));
	vi.stubGlobal('matchMedia', matchMedia);
	vi.stubGlobal('innerWidth', width);
	vi.stubGlobal('window', { matchMedia, innerWidth: width });
}

describe('standMode service', () => {
	let mockStorage: Storage;

	beforeEach(() => {
		vi.resetModules();
		mockStorage = makeStorage();
		vi.stubGlobal('localStorage', mockStorage);
		stubViewport({ coarse: false, width: 1280 });
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('buildQrTargetUrl зберігає шлях і параметри перегляду, але прибирає службові параметри', async () => {
		const { buildQrTargetUrl } = await import('./qrUrl');
		const cleaned = buildQrTargetUrl(
			'https://teatralo4ka.odesa.ua/en/projects/galaxy-graduates?view=list&stand=qr&debug=1&hotkeys=off'
		);
		expect(cleaned).toBe('https://teatralo4ka.odesa.ua/en/projects/galaxy-graduates?view=list');
	});

	it('типовий режим adaptive: на ПК показує QR першим, на телефоні — месенджери', async () => {
		const { standMode } = await import('./standMode.svelte');
		expect(standMode.mode).toBe('adaptive');
		expect(standMode.enabled).toBe(true);

		stubViewport({ coarse: true, width: 390 });
		expect(standMode.enabled).toBe(false);

		stubViewport({ coarse: false, width: 700 });
		expect(standMode.enabled).toBe(false);
	});

	it('відновлює збережений режим зі сховища (включно зі старими 1/0)', async () => {
		vi.stubGlobal('localStorage', makeStorage({ [`${STORAGE_PREFIX}standMode`]: 'messengers' }));
		const mod1 = await import('./standMode.svelte');
		expect(mod1.standMode.mode).toBe('messengers');
		expect(mod1.standMode.enabled).toBe(false);

		vi.resetModules();
		vi.stubGlobal('localStorage', makeStorage({ [`${STORAGE_PREFIX}standMode`]: '1' }));
		stubViewport({ coarse: true, width: 390 });
		const mod2 = await import('./standMode.svelte');
		expect(mod2.standMode.mode).toBe('qr');
		expect(mod2.standMode.enabled).toBe(true);
	});

	it('applyParam підтримує messengers, adaptive, qr, 1, 0', async () => {
		const { standMode } = await import('./standMode.svelte');

		standMode.applyParam('messengers');
		expect(standMode.mode).toBe('messengers');
		expect(mockStorage.getItem(`${STORAGE_PREFIX}standMode`)).toBe('messengers');

		standMode.applyParam('1');
		expect(standMode.mode).toBe('qr');
		expect(mockStorage.getItem(`${STORAGE_PREFIX}standMode`)).toBe('qr');

		standMode.applyParam('adaptive');
		expect(standMode.mode).toBe('adaptive');
		expect(mockStorage.getItem(`${STORAGE_PREFIX}standMode`)).toBe('adaptive');

		standMode.applyParam('0');
		expect(standMode.mode).toBe('messengers');
	});

	it('handleContactClick перехоплює клік коли enabled=true', async () => {
		const { standMode } = await import('./standMode.svelte');
		standMode.setMode('messengers');

		const eventNormal = {
			preventDefault: vi.fn(),
			stopPropagation: vi.fn()
		} as unknown as MouseEvent;
		expect(standMode.handleContactClick(eventNormal)).toBe(false);
		expect(eventNormal.preventDefault).not.toHaveBeenCalled();

		standMode.setMode('qr');
		const eventStand = {
			preventDefault: vi.fn(),
			stopPropagation: vi.fn()
		} as unknown as MouseEvent;
		expect(standMode.handleContactClick(eventStand)).toBe(true);
		expect(eventStand.preventDefault).toHaveBeenCalledTimes(1);
		expect(eventStand.stopPropagation).toHaveBeenCalledTimes(1);
		expect(standMode.modalOpen).toBe(true);

		standMode.closeModal();
		expect(standMode.modalOpen).toBe(false);
	});
});
