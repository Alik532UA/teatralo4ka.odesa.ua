import { describe, it, expect, beforeEach, vi } from 'vitest';
import { storage } from './storage';
import {
	hasPrivateContactsViewerHint,
	setPrivateContactsViewerHint
} from './privateContactsVisibility.svelte';

describe('privateContactsViewerHint', () => {
	const store = new Map<string, string>();

	beforeEach(() => {
		store.clear();
		vi.spyOn(storage, 'get').mockImplementation((key) => store.get(key) ?? null);
		vi.spyOn(storage, 'set').mockImplementation((key, value) => {
			store.set(key, value);
			return true;
		});
		vi.spyOn(storage, 'remove').mockImplementation((key) => {
			store.delete(key);
		});
	});

	it('за замовчуванням повертає false і керується маркером через фасад storage', () => {
		expect(hasPrivateContactsViewerHint()).toBe(false);
		setPrivateContactsViewerHint(true);
		expect(hasPrivateContactsViewerHint()).toBe(true);
		expect(store.get('admin_contacts_hint')).toBe('1');
		setPrivateContactsViewerHint(false);
		expect(hasPrivateContactsViewerHint()).toBe(false);
	});
});
