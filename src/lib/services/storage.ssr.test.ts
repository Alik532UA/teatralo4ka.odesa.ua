// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ browser: false }));

import { session, storage } from './storage';

describe('storage facade during SSR', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('does not even access Web Storage globals', () => {
		let accesses = 0;
		const localDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
		const sessionDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
		Object.defineProperty(globalThis, 'localStorage', {
			configurable: true,
			get() {
				accesses++;
				throw new DOMException('unavailable during SSR', 'SecurityError');
			}
		});
		Object.defineProperty(globalThis, 'sessionStorage', {
			configurable: true,
			get() {
				accesses++;
				throw new DOMException('unavailable during SSR', 'SecurityError');
			}
		});

		expect(storage.get('theme')).toBeNull();
		expect(storage.set('theme', 'dark')).toBe(false);
		expect(session.get('tab')).toBeNull();
		expect(session.set('tab', '1')).toBe(false);
		expect(accesses).toBe(0);

		if (localDescriptor) Object.defineProperty(globalThis, 'localStorage', localDescriptor);
		else delete (globalThis as { localStorage?: Storage }).localStorage;
		if (sessionDescriptor) Object.defineProperty(globalThis, 'sessionStorage', sessionDescriptor);
		else delete (globalThis as { sessionStorage?: Storage }).sessionStorage;
	});
});
