import { canManageSubmissions, canViewGraduateContacts } from '#lib/services/userProfile';
import type { UserProfile } from '#lib/controllers/auth.svelte';

export type AdminSectionId = 'submissions' | 'content' | 'settings' | 'contacts' | 'users';

export interface AdminSection {
	id: AdminSectionId;
	path: `/admin/${AdminSectionId}`;
	/** Ключ короткої назви в меню. */
	labelKey: string;
}

/**
 * Розділи адмінки, доступні людині, — у порядку того, як часто туди ходять.
 *
 * Меню в шапці й головна адмінки читають той самий перелік, тож розійтися в
 * тому, кому що показувати, вони не можуть.
 */
export function adminSections(profile: UserProfile | null, projectId: string): AdminSection[] {
	const isSuper = profile?.isSuperAdmin === true;
	const perms = profile?.projects?.[projectId]?.permissions;

	const allowed: Record<AdminSectionId, boolean> = {
		submissions: canManageSubmissions(profile, projectId),
		content:
			isSuper ||
			Boolean(
				perms?.canCreateArticles ||
					perms?.canEditArticles ||
					perms?.canDeleteArticles ||
					perms?.canCreatePages ||
					perms?.canEditPages ||
					perms?.canDeletePages
			),
		settings: isSuper || Boolean(perms?.canManageSettings),
		contacts: canViewGraduateContacts(profile, projectId),
		users: isSuper || Boolean(perms?.canManageUsers)
	};

	const order: AdminSectionId[] = ['submissions', 'content', 'settings', 'contacts', 'users'];
	return order
		.filter((id) => allowed[id])
		.map((id) => ({ id, path: `/admin/${id}` as const, labelKey: `admin.nav.${id}` }));
}
