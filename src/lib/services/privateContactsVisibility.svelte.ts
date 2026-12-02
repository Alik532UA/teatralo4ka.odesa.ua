import { storage } from '#lib/services/storage';

const VISIBILITY_STORAGE_KEY = 'admin_show_graduate_contacts';
const ACCESS_HINT_STORAGE_KEY = 'admin_contacts_hint';

/**
 * Легкий клієнтський маркер про те, що поточний браузер мав активну адмін-сесію
 * з доступом до приватних контактів. Не є перевіркою прав (доступ гарантують
 * Firebase Auth і `firestore.rules`), але дозволяє не тягнути Firebase SDK на
 * публічних сторінках випускників для анонімних відвідувачів.
 */
export function hasPrivateContactsViewerHint(): boolean {
	return storage.get(ACCESS_HINT_STORAGE_KEY) === '1';
}

export function setPrivateContactsViewerHint(allowed: boolean): void {
	if (allowed) {
		storage.set(ACCESS_HINT_STORAGE_KEY, '1');
	} else {
		storage.remove(ACCESS_HINT_STORAGE_KEY);
	}
}

class PrivateContactsVisibilityService {
	visible = $state(this.readInitial());

	private readInitial(): boolean {
		const saved = storage.get(VISIBILITY_STORAGE_KEY);
		return saved === null ? true : saved === 'true';
	}

	setVisible(next: boolean) {
		this.visible = next;
		storage.set(VISIBILITY_STORAGE_KEY, next ? 'true' : 'false');
	}

	toggle() {
		this.setVisible(!this.visible);
	}
}

export const privateContactsVisibility = new PrivateContactsVisibilityService();
