import { storage } from '$lib/services/storage';

const STORAGE_KEY = 'admin_show_graduate_contacts';

class PrivateContactsVisibilityService {
	visible = $state(this.readInitial());

	private readInitial(): boolean {
		const saved = storage.get(STORAGE_KEY);
		return saved === null ? true : saved === 'true';
	}

	setVisible(next: boolean) {
		this.visible = next;
		storage.set(STORAGE_KEY, next ? 'true' : 'false');
	}

	toggle() {
		this.setVisible(!this.visible);
	}
}

export const privateContactsVisibility = new PrivateContactsVisibilityService();
