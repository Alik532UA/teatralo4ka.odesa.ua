<script lang="ts">
	import Select from '#lib/components/ui/Select.svelte';
	import { authService, type UserProfile } from '#lib/controllers/auth.svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { collection, getDocs, doc, updateDoc, query, orderBy, setDoc, deleteDoc, where, serverTimestamp, limit } from 'firebase/firestore';
	import { ADMIN_USERS_LIMIT } from '#lib/firebase/queryLimits';
	import { db } from '#lib/firebase/config';
	import { toFriendlyMessage, logError } from '#lib/services/firebaseErrors';
	import { canGrantPermission, grantablePermissions, noPermissions, type PermissionKey } from '#lib/services/userProfile';
	import { onMount } from 'svelte';
	import { t } from 'svelte-i18n';
	import { GraduationCap, Save, School, Shield, Trash2, User as UserIcon, UserCheck, UserCog, UserPlus, X } from '@lucide/svelte';
	import { focusTrap } from '#lib/utils/focusTrap';

	const ADMIN_PERM_FIELDS = [
		['canManageUsers', 'admin.users.manageUsers'],
		['canManageSettings', 'admin.users.manageSettings'],
		['canViewGraduateContacts', 'admin.users.viewGraduateContacts']
	] as const;

	const DEFAULT_PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';

	const ROLES = [
		{ id: 'admin', label: 'admin.users.projectAdmins', icon: School, color: '#3b82f6' },
		{ id: 'moderator', label: 'admin.users.moderators', icon: UserCog, color: '#10b981' },
		{ id: 'assistant', label: 'admin.users.assistants', icon: GraduationCap, color: '#f59e0b' }
	];

	/**
	 * Користувач, прочитаний із Firestore: профіль плюс id документа.
	 * Раніше тут стояв `any[]`, і жодне з дванадцяти звернень до полів у цьому
	 * файлі не перевірялося взагалі.
	 *
	 * `originalProjectsJson` — знімок доступів на момент завантаження, за яким
	 * сторінка розуміє, чи є незбережені зміни. Поле службове і в Firestore не
	 * пишеться; у типі воно тому, що інакше про нього не знає ніхто, крім трьох
	 * рядків, які його вживають.
	 */
	type AdminUser = UserProfile & { id: string; originalProjectsJson?: string };

	let users = $state<AdminUser[]>([]);
	let loading = $state(true);
	let savingId = $state<string | null>(null);

	let showAddForm = $state(false);
	let newUser = $state({
		email: '',
		role: 'assistant',
		projectId: DEFAULT_PROJECT_ID,
		permissions: {
			canCreateArticles: true,
			canEditArticles: true,
			canDeleteArticles: false,
			canCreatePages: false,
			canEditPages: false,
			canDeletePages: false,
			canManageUsers: false,
			canManageSettings: false,
			canViewGraduateContacts: false
		}
	});

	const isSuperAdmin = $derived(authService.profile?.isSuperAdmin === true);
	const adminProjects = $derived(
		isSuperAdmin 
			? Object.keys(authService.profile?.projects || {}) 
			: (authService.profile?.projects?.[DEFAULT_PROJECT_ID]?.permissions?.canManageUsers 
				? [DEFAULT_PROJECT_ID] 
				: [])
	);

	const groupedUsers = $derived.by(() => {
		const groups = {
			superadmin: [] as AdminUser[],
			admin: [] as AdminUser[],
			moderator: [] as AdminUser[],
			assistant: [] as AdminUser[]
		};

		for (const user of users) {
			// If superadmin - show all. If not - only users in the current project
			if (isSuperAdmin || (user.projects && user.projects[DEFAULT_PROJECT_ID])) {
				if (user.isSuperAdmin) {
					groups.superadmin.push(user);
				} else {
					let highestRole = 'assistant';
					// For superadmin, use the overall highest role.
					// For project admin, use the role in the current project.
					if (isSuperAdmin) {
						for (const pData of Object.values(user.projects)) {
							if (pData.role === 'admin') {
								highestRole = 'admin';
								break;
							} else if (pData.role === 'moderator' && highestRole !== 'admin') {
								highestRole = 'moderator';
							}
						}
					} else {
						highestRole = user.projects[DEFAULT_PROJECT_ID]?.role || 'assistant';
					}
					groups[highestRole as keyof typeof groups].push(user);
				}
			}
		}
		return groups;
	});

	$effect(() => {
		if (!authService.loading && !isSuperAdmin && adminProjects.length === 0) {
			goto(resolve('/admin'));
		}
	});

	async function loadUsers() {
		loading = true;
		try {
			let q;
			if (isSuperAdmin) {
				// Межа обов'язкова (CLOUD-DATABASE-v9 § 7.1): колекція `users`
				// спільна на всі сайти екосистеми, тож росте вона не від цього
				// проєкту, а від сусідніх.
				q = query(collection(db, 'users'), orderBy('email'), limit(ADMIN_USERS_LIMIT));
			} else {
				q = query(collection(db, 'users'), where('projectIds', 'array-contains', DEFAULT_PROJECT_ID), limit(ADMIN_USERS_LIMIT));
			}
			const snapshot = await getDocs(q);
			users = snapshot.docs.map(d => {
				const data = d.data();

				// Ensure permissions exist to prevent undefined binding errors
				const safeProjects = { ...data.projects };
				for (const pid in safeProjects) {
					if (!safeProjects[pid].permissions) {
						safeProjects[pid].permissions = noPermissions();
					} else {
						// Migration/Fallback for old schema
						const p = safeProjects[pid].permissions;
						if (p.canCreate !== undefined && p.canCreateArticles === undefined) {
							p.canCreateArticles = p.canCreate;
							p.canEditArticles = p.canEdit;
							p.canDeleteArticles = p.canDelete;
							delete p.canCreate;
							delete p.canEdit;
							delete p.canDelete;
						}
						for (const key of [
							'canCreateArticles',
							'canEditArticles',
							'canDeleteArticles',
							'canCreatePages',
							'canEditPages',
							'canDeletePages',
							'canManageUsers',
							'canManageSettings',
							'canViewGraduateContacts'
						] as const) {
							if (p[key] === undefined) p[key] = false;
						}
					}
				}

				return { 
					id: d.id, 
					email: data.email, 
					isSuperAdmin: data.isSuperAdmin,
					projects: safeProjects,
					projectIds: data.projectIds || Object.keys(safeProjects), // Fallback if missing
					originalProjectsJson: JSON.stringify(safeProjects)
				};
			});
		} catch (e) {
			logError(e);
		} finally {
			loading = false;
		}
	}

	onMount(loadUsers);

	function canManageProject(projectId: string, targetRole: string) {
		if (isSuperAdmin) return true;

		// Strict scope: only the current project
		if (projectId !== DEFAULT_PROJECT_ID) return false;

		// Check permissions in the current project
		const myData = authService.profile?.projects?.[DEFAULT_PROJECT_ID];
		if (!myData?.permissions?.canManageUsers) return false;

		const myRole = myData.role;

		// Superadmin cannot be managed by project admins
		if (targetRole === 'superadmin') return false;

		// Admin can manage moderators and assistants
		if (myRole === 'admin' && (targetRole === 'moderator' || targetRole === 'assistant')) return true;

		// Moderator can manage ONLY assistants
		if (myRole === 'moderator' && targetRole === 'assistant') return true;

		// Assistant cannot manage anyone (even if they have canManageUsers=true, it only grants visibility)
		return false;
	}

	/** Перемикач права, якого керівник не має сам, вимкнений: правила його відхилять. */
	const canGrant = (key: PermissionKey, projectId: string) =>
		canGrantPermission(authService.profile, projectId, key);

	async function handleAddSubmit() {
		const email = newUser.email.toLowerCase().trim();
		if (!email.includes('@')) {
			toast.error($t('admin.users.invalidEmail'));
			return;
		}

		if (!canManageProject(newUser.projectId, newUser.role)) {
			toast.error($t('admin.users.noManagePerms'));
			return;
		}

		// email у профілі необов'язковий — запис без нього просто не збіжиться,
		// а раніше цей рядок кидав би "Cannot read properties of undefined".
		const existingUser = users.find((u) => u.email?.toLowerCase() === email);
		savingId = 'new';
		const permissions = grantablePermissions(authService.profile, newUser.projectId, newUser.permissions);
		
		try {
			if (!existingUser) {
				const newDocRef = doc(db, 'users', email);
				await setDoc(newDocRef, {
					email: email,
					isSuperAdmin: false,
					projects: {
						[newUser.projectId]: {
							role: newUser.role,
							permissions
						}
					},
					projectIds: [newUser.projectId],
					lastModifiedProject: newUser.projectId,
					createdAt: serverTimestamp(),
					_createdByUid: authService.user?.uid ?? ''
				});
			} else {
				const userRef = doc(db, 'users', existingUser.id);
				const updatedProjects = { ...existingUser.projects, [newUser.projectId]: { role: newUser.role, permissions } };
				await updateDoc(userRef, {
					projects: updatedProjects,
					projectIds: Object.keys(updatedProjects),
					lastModifiedProject: newUser.projectId
				});
			}
			
			toast.success($t('admin.users.grantAccessSuccess'));
			showAddForm = false;
			newUser.email = '';
			await loadUsers();
		} catch (e) {
			logError(e);
			toast.error(toFriendlyMessage(e));
		} finally {
			savingId = null;
		}
	}

	async function updateProjectAccess(user: AdminUser, projectId: string) {
		if (isSelf(user.id)) {
			toast.error($t('admin.users.cannotChangeSelf'));
			return;
		}
		const pData = user.projects[projectId];
		if (!canManageProject(projectId, pData.role)) {
			toast.error($t('admin.users.noUpdatePerms'));
			return;
		}

		savingId = `${user.id}-${projectId}`;
		try {
			const userRef = doc(db, 'users', user.id);
			const updatedProjects = { ...user.projects };
			// Ensure we are assigning the reference directly to avoid dot-notation path parsing by Firestore
			updatedProjects[projectId] = pData;
			
			await updateDoc(userRef, {
				projects: updatedProjects,
				projectIds: Object.keys(updatedProjects),
				lastModifiedProject: projectId
			});
			toast.success($t('admin.users.rightsUpdated'));
			user.originalProjectsJson = JSON.stringify(user.projects);
		} catch (e) {
			logError(e);
			toast.error(toFriendlyMessage(e));
		} finally {
			savingId = null;
		}
	}

	async function removeProjectAccess(user: AdminUser, projectId: string) {
		if (isSelf(user.id)) return;
		if (!canManageProject(projectId, user.projects[projectId].role)) {
			toast.error($t('admin.users.noUpdatePerms'));
			return;
		}
		if (!(await toast.confirm($t('admin.users.confirmDeleteProject', { values: { projectId } })))) return;

		savingId = `${user.id}-${projectId}`;
		try {
			const userRef = doc(db, 'users', user.id);
			const updatedProjects = { ...user.projects };
			delete updatedProjects[projectId];
			await updateDoc(userRef, { 
				projects: updatedProjects,
				projectIds: Object.keys(updatedProjects),
				lastModifiedProject: projectId
			});
			toast.success($t('admin.users.accessRemoved'));
			await loadUsers();
		} catch (e) {
			logError(e);
			toast.error(toFriendlyMessage(e));
		} finally {
			savingId = null;
		}
	}

	// Delete Modal State
	let deleteConfirmModal = $state<{ open: boolean, user: AdminUser | null }>({ open: false, user: null });
	let deleteConfirmInput = $state('');

	async function deleteFullUser(user: AdminUser) {
		if (isSelf(user.id)) return;

		// Firestore rules дозволяють delete тільки superadmin або самому собі (uid == userId)
		const canDelete = isSuperAdmin;

		if (!canDelete) {
			toast.error($t('admin.users.superAdminOnly'));
			return;
		}

		deleteConfirmModal = { open: true, user };
		deleteConfirmInput = '';
	}

	async function handleModalDelete() {
		if (deleteConfirmInput.toLowerCase() !== 'delete' || !deleteConfirmModal.user) return;

		const user = deleteConfirmModal.user;
		savingId = user.id;
		deleteConfirmModal = { open: false, user: null };

		try {
			await deleteDoc(doc(db, 'users', user.id));
			toast.success($t('admin.users.accountDeleted'));
			await loadUsers();
		} catch (e) {
			logError(e);
			toast.error(toFriendlyMessage(e));
		} finally {
			savingId = null;
		}
	}

	function isSelf(userId: string) {
		const currentUser = authService.user;
		if (!currentUser) return false;
		return userId === currentUser.uid || userId.toLowerCase() === currentUser.email?.toLowerCase();
	}
</script>

<section class="admin-users admin-page container" style="max-width: 1400px;">
	<div class="uh-header">
		<div class="uh-title-group">
			<div>
				<h1 class="uh-title">{$t('admin.users.title')}</h1>
				<p class="uh-subtitle">{$t('admin.users.subtitle')}</p>
			</div>
			{#if !loading}<span class="uh-count">{users.length}</span>{/if}
		</div>
		<div class="uh-actions">
			<button class="uh-grant-btn" onclick={() => showAddForm = !showAddForm} aria-label={showAddForm ? $t('admin.users.cancel') : $t('admin.users.grantAccess')}>
				<UserPlus size={18} />
				<span class="uh-grant-label">{showAddForm ? $t('admin.users.cancel') : $t('admin.users.grantAccess')}</span>
			</button>
		</div>
	</div>

	{#if loading}
		<div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 400px; gap: 1.5rem;">
			<div class="loader"></div>
			<p style="font-size: 1.1rem; opacity: 0.7;">{$t('admin.dashboard.loading')}</p>
		</div>
	{:else}
		<div class="users-hierarchy">
			{#if groupedUsers.superadmin.length > 0}
				<div class="role-section">
					<h2 class="role-title">
						<Shield size={32} color="#ef4444" />
						{$t('admin.users.superadmins')}
					</h2>
					<div class="users-grid">
						{#each groupedUsers.superadmin as user (user.id)}
							{@render userCard(user)}
						{/each}
					</div>
				</div>
			{/if}

			{#if groupedUsers.admin.length > 0}
				<div class="role-section">
					<h2 class="role-title">
						<School size={32} color="#3b82f6" />
						{$t('admin.users.projectAdmins')}
					</h2>
					<div class="users-grid">
						{#each groupedUsers.admin as user (user.id)}
							{@render userCard(user)}
						{/each}
					</div>
				</div>
			{/if}

			{#if groupedUsers.moderator.length > 0}
				<div class="role-section">
					<h2 class="role-title">
						<UserCog size={32} color="#10b981" />
						{$t('admin.users.moderators')}
					</h2>
					<div class="users-grid">
						{#each groupedUsers.moderator as user (user.id)}
							{@render userCard(user)}
						{/each}
					</div>
				</div>
			{/if}

			{#if groupedUsers.assistant.length > 0}
				<div class="role-section">
					<h2 class="role-title">
						<GraduationCap size={32} color="#f59e0b" />
						{$t('admin.users.assistants')}
					</h2>
					<div class="users-grid">
						{#each groupedUsers.assistant as user (user.id)}
							{@render userCard(user)}
						{/each}
					</div>
				</div>
			{/if}
		</div>
	{/if}

	{#if showAddForm}
		<div
			class="modal-overlay"
			onclick={() => showAddForm = false}
			onkeydown={(e) => e.key === 'Escape' && (showAddForm = false)}
			role="button"
			tabindex="0"
			aria-label={$t('common.close')}
		>
			<div class="add-modal" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" tabindex="0" {@attach focusTrap()}>
				<div class="modal-header" style="color: var(--accent-primary, #2196ba);">
					<UserPlus size={28} />
					<span>{$t('admin.users.grantAccess')}</span>
					<button class="add-modal-close" onclick={() => showAddForm = false} aria-label={$t('common.close')} data-testid="add-user-modal-close-btn"><X size={20} /></button>
				</div>

				<div class="add-form-body">
					<!-- Email -->
					<label class="add-label" for="new-user-email">{$t('admin.users.emailLabel')}</label>
					<input
						id="new-user-email"
						type="email"
						class="add-input"
						bind:value={newUser.email}
						placeholder="user@example.com"
						autocomplete="off"
					/>

					<!-- Project -->
					{#if isSuperAdmin}
						<label class="add-label" for="new-user-project">{$t('admin.users.projectLabel')}</label>
						<input id="new-user-project" type="text" class="add-input" bind:value={newUser.projectId} />
					{/if}

					<!-- Role -->
					<label class="add-label" for="new-user-role">{$t('admin.users.roleLabel')}</label>
					<Select
						bind:value={newUser.role}
						options={ROLES.map((r) => ({
							value: r.id,
							label: $t(r.label),
							disabled: !isSuperAdmin && r.id === 'admin'
						}))}
						ariaLabel={$t('admin.users.roleLabel')}
						testId="admin-users-new-role-select"
					/>

					<!-- Permissions -->
					<span class="add-label">{$t('admin.users.permsContent')}</span>
					<div class="add-perms">
						<label class="switch-label">
							<input type="checkbox" class="switch-input" bind:checked={newUser.permissions.canCreateArticles} disabled={!canGrant('canCreateArticles', newUser.projectId)} />
							<span class="switch-slider"></span>
							<span class="switch-text">{$t('admin.users.create')}</span>
						</label>
						<label class="switch-label">
							<input type="checkbox" class="switch-input" bind:checked={newUser.permissions.canEditArticles} disabled={!canGrant('canEditArticles', newUser.projectId)} />
							<span class="switch-slider"></span>
							<span class="switch-text">{$t('admin.users.edit')}</span>
						</label>
						<label class="switch-label">
							<input type="checkbox" class="switch-input" bind:checked={newUser.permissions.canDeleteArticles} disabled={!canGrant('canDeleteArticles', newUser.projectId)} />
							<span class="switch-slider"></span>
							<span class="switch-text">{$t('admin.users.delete')}</span>
						</label>
					</div>

					<span class="add-label">{$t('admin.users.permsPages')}</span>
					<div class="add-perms">
						<label class="switch-label">
							<input type="checkbox" class="switch-input" bind:checked={newUser.permissions.canCreatePages} disabled={!canGrant('canCreatePages', newUser.projectId)} />
							<span class="switch-slider"></span>
							<span class="switch-text">{$t('admin.users.create')}</span>
						</label>
						<label class="switch-label">
							<input type="checkbox" class="switch-input" bind:checked={newUser.permissions.canEditPages} disabled={!canGrant('canEditPages', newUser.projectId)} />
							<span class="switch-slider"></span>
							<span class="switch-text">{$t('admin.users.edit')}</span>
						</label>
						<label class="switch-label">
							<input type="checkbox" class="switch-input" bind:checked={newUser.permissions.canDeletePages} disabled={!canGrant('canDeletePages', newUser.projectId)} />
							<span class="switch-slider"></span>
							<span class="switch-text">{$t('admin.users.delete')}</span>
						</label>
					</div>

					<span class="add-label">{$t('admin.users.permsAdmin')}</span>
					<div class="add-perms">
						{#each ADMIN_PERM_FIELDS as [permKey, labelKey] (permKey)}
							<label class="switch-label">
								<input type="checkbox" class="switch-input" bind:checked={newUser.permissions[permKey]} disabled={!canGrant(permKey, newUser.projectId)} />
								<span class="switch-slider"></span>
								<span class="switch-text">{$t(labelKey)}</span>
							</label>
						{/each}
					</div>
				</div>

				<div class="modal-footer">
					<button class="btn-cancel-modal" onclick={() => showAddForm = false}>{$t('admin.users.cancel')}</button>
					<button
						class="btn-confirm-delete is-ready"
						style="background: var(--accent-primary, #2196ba); box-shadow: 0 4px 12px rgba(33,150,186,0.3);"
						onclick={handleAddSubmit}
						disabled={savingId === 'new' || !newUser.email.includes('@')}
					>
						{#if savingId === 'new'}...{:else}<UserPlus size={16} /> {$t('admin.users.grantAccess')}{/if}
					</button>
				</div>
			</div>
		</div>
	{/if}

	{#if deleteConfirmModal.open}
		<div 
			class="modal-overlay" 
			onclick={() => deleteConfirmModal = { open: false, user: null }}
			onkeydown={(e) => e.key === 'Escape' && (deleteConfirmModal = { open: false, user: null })}
			role="button"
			tabindex="0"
			aria-label={$t('common.closeModal')}
		>
			<div class="delete-modal" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="delete-modal-title" tabindex="0" {@attach focusTrap()}>
				<div class="modal-header">
					<Trash2 size={32} />
					<span id="delete-modal-title">{$t('admin.users.confirmDeleteTitle')}</span>
				</div>
				<p style="font-size: 1.1rem; line-height: 1.6;">
					{$t('admin.users.confirmDeleteText')} 
					<strong>{deleteConfirmModal.user?.email}</strong>? 
					{$t('admin.users.confirmDeleteWarning')}
				</p>
				<div style="display: flex; flex-direction: column; gap: 0.5rem;">
					<label for="delete-confirm" style="font-size: 0.9rem; opacity: 0.7;">
						{$t('admin.users.typeDelete')}
					</label>
					<input 
						type="text" 
						id="delete-confirm" 
						class="delete-input" 
						bind:value={deleteConfirmInput} 
						placeholder="delete" 
						autocomplete="off"
					/>
				</div>
				<div class="modal-footer">
					<button class="btn-cancel-modal" onclick={() => deleteConfirmModal = { open: false, user: null }}>
						{$t('admin.users.cancel')}
					</button>
					<button 
						class="btn-confirm-delete {deleteConfirmInput.toLowerCase() === 'delete' ? 'is-ready' : ''}" 
						disabled={deleteConfirmInput.toLowerCase() !== 'delete'}
						onclick={handleModalDelete}
					>
						{$t('admin.users.deleteBtn')}
					</button>
				</div>
			</div>
		</div>
	{/if}
	</section>


<!-- ===================== User Card (Modern Switches) ===================== -->
{#snippet userCard(user: AdminUser)}
	{@const hasChanges = JSON.stringify(user.projects) !== user.originalProjectsJson}
	<div class="user-card v3-modern {isSelf(user.id) ? 'is-self' : ''} {hasChanges ? 'has-changes' : ''}" data-testid="admin-users-row-{user.id}">
		{#if isSelf(user.id)}<div class="self-tag"><UserCheck size={14} /> {$t('admin.users.itsYou')}</div>{/if}
		<div class="v3-header">
			<div class="user-avatar" style={user.isSuperAdmin ? 'background: #dc2626; color: white;' : ''}>
				{#if user.isSuperAdmin}<Shield size={24} />{:else}<UserIcon size={24} />{/if}
			</div>
			<div class="v3-user-info">
				<h3>{user.email}</h3>
				<code>ID: {user.id}</code>
			</div>
			<div style="display: flex; gap: 1rem; align-items: center;">
				{#if hasChanges}
					<span class="unsaved-badge">{$t('admin.users.unsavedChanges')}</span>
				{/if}
				{#if !isSelf(user.id) && user.projects[DEFAULT_PROJECT_ID] && canManageProject(DEFAULT_PROJECT_ID, user.projects[DEFAULT_PROJECT_ID].role)}
					<button 
						onclick={() => updateProjectAccess(user, DEFAULT_PROJECT_ID)} 
						disabled={savingId === `${user.id}-${DEFAULT_PROJECT_ID}` || !hasChanges}
						class="btn-save-small v3-header-save {hasChanges ? 'is-active' : ''}"
					>
						{#if savingId === `${user.id}-${DEFAULT_PROJECT_ID}`}...{:else}<Save size={18} /> {$t('admin.users.save')}{/if}
					</button>
				{/if}
				{#if !isSelf(user.id) && (isSuperAdmin || (user.projects[DEFAULT_PROJECT_ID] && canManageProject(DEFAULT_PROJECT_ID, user.projects[DEFAULT_PROJECT_ID].role)))}
					<button class="btn-delete-full" onclick={() => deleteFullUser(user)} title={$t('admin.users.deleteAccount')}>
						<Trash2 size={18} />
					</button>
				{/if}
			</div>
		</div>

		<details class="v3-details" open={!isSelf(user.id) && !!hasChanges}>
		<summary data-testid="admin-users-perms-{user.id}-btn">{$t('admin.users.permissions')}</summary>
		<div class="v3-projects">
			{#if Object.keys(user.projects).length === 0 && !user.isSuperAdmin}
				<div class="v3-empty">{$t('admin.users.noProjects')}</div>
			{/if}
			{#each Object.entries(user.projects) as [projectId, pDataRaw] (projectId)}
				{@const pData = pDataRaw}
				<div class="v3-project-row">
					<div class="v3-left">
						<div class="v3-project-title">
							<strong>{projectId}</strong>
							{#if !isSelf(user.id) && canManageProject(projectId, pData.role)}
								<button class="btn-icon" aria-label={$t('admin.users.removeAccess')} onclick={() => removeProjectAccess(user, projectId)}><X size={14} /></button>
							{/if}
						</div>
						<Select
							bind:value={pData.role}
							disabled={isSelf(user.id) || !canManageProject(projectId, pData.role)}
							options={ROLES.map((r) => ({
								value: r.id,
								label: $t(r.label),
								disabled: !isSuperAdmin && r.id === 'admin'
							}))}
							ariaLabel={$t('admin.users.roleLabel')}
							testId="admin-users-project-role-select"
						/>
					</div>
					<div class="v3-right">
						<div class="v3-switch-group">
							<span class="v3-group-label">{$t('admin.users.permsContent')}</span>
							<label class="switch-label">
								<input type="checkbox" class="switch-input" bind:checked={pData.permissions.canCreateArticles} disabled={isSelf(user.id) || !canManageProject(projectId, pData.role) || !canGrant('canCreateArticles', projectId)} />
								<span class="switch-slider"></span>
								<span class="switch-text">{$t('admin.users.create')}</span>
							</label>
							<label class="switch-label">
								<input type="checkbox" class="switch-input" bind:checked={pData.permissions.canEditArticles} disabled={isSelf(user.id) || !canManageProject(projectId, pData.role) || !canGrant('canEditArticles', projectId)} />
								<span class="switch-slider"></span>
								<span class="switch-text">{$t('admin.users.edit')}</span>
							</label>
							<label class="switch-label">
								<input type="checkbox" class="switch-input" bind:checked={pData.permissions.canDeleteArticles} disabled={isSelf(user.id) || !canManageProject(projectId, pData.role) || !canGrant('canDeleteArticles', projectId)} />
								<span class="switch-slider"></span>
								<span class="switch-text">{$t('admin.users.delete')}</span>
							</label>
						</div>
						<div class="v3-switch-group">
							<span class="v3-group-label">{$t('admin.users.permsPages')}</span>
							<label class="switch-label">
								<input type="checkbox" class="switch-input" bind:checked={pData.permissions.canCreatePages} disabled={isSelf(user.id) || !canManageProject(projectId, pData.role) || !canGrant('canCreatePages', projectId)} />
								<span class="switch-slider"></span>
								<span class="switch-text">{$t('admin.users.create')}</span>
							</label>
							<label class="switch-label">
								<input type="checkbox" class="switch-input" bind:checked={pData.permissions.canEditPages} disabled={isSelf(user.id) || !canManageProject(projectId, pData.role) || !canGrant('canEditPages', projectId)} />
								<span class="switch-slider"></span>
								<span class="switch-text">{$t('admin.users.edit')}</span>
							</label>
							<label class="switch-label">
								<input type="checkbox" class="switch-input" bind:checked={pData.permissions.canDeletePages} disabled={isSelf(user.id) || !canManageProject(projectId, pData.role) || !canGrant('canDeletePages', projectId)} />
								<span class="switch-slider"></span>
								<span class="switch-text">{$t('admin.users.delete')}</span>
							</label>
						</div>
						<div class="v3-switch-group">
							<span class="v3-group-label">{$t('admin.users.permsAdmin')}</span>
							{#each ADMIN_PERM_FIELDS as [permKey, labelKey] (permKey)}
								<label class="switch-label">
									<input type="checkbox" class="switch-input" bind:checked={pData.permissions[permKey]} disabled={isSelf(user.id) || !canManageProject(projectId, pData.role) || !canGrant(permKey, projectId)} />
									<span class="switch-slider"></span>
									<span class="switch-text">{$t(labelKey)}</span>
								</label>
							{/each}
						</div>
					</div>
				</div>
			{/each}
		</div>
		</details>
	</div>
{/snippet}

<style>
	.v3-details summary { padding: 0.75rem 1.5rem; min-height: 44px; font-weight: 700; color: var(--accent-text); cursor: pointer; }
	.users-hierarchy {
		display: flex;
		flex-direction: column;
		gap: 2rem;
	}

	.role-section {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.role-title {
		display: flex;
		align-items: center;
		gap: 1rem;
		font-family: var(--font-heading);
		font-size: 1.25rem;
		flex-wrap: wrap;
		overflow-wrap: anywhere;
		color: var(--text-title);
		margin: 0;
		padding-bottom: 0.5rem;
		border-bottom: 2px solid rgba(0,0,0,0.05);
	}

	.users-grid {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.user-card {
		background: var(--bg-card);
		border-radius: 18px;
		padding: 0;
		border: var(--hairline-width) solid var(--color-border);
		box-shadow: 0 10px 40px rgba(0,0,0,0.03);
		display: flex;
		flex-direction: column;
		position: relative;
		overflow: hidden;
		transition: all 0.3s ease;
	}
	.user-card.is-self { background: rgba(0,0,0,0.01); border-style: dashed; }
	.user-card.has-changes { border: 2px solid #f97316 !important; box-shadow: 0 10px 40px rgba(249, 115, 22, 0.15); }

	.self-tag {
		align-self: flex-start; margin: 0.75rem 1.5rem 0;
		/* Див. .skip-link у HeaderSection: тло — колір тексту, отже текст
		   бере --bg-card. Білий на --text-main у темній темі давав 1.10:1. */
		background: var(--text-main); color: var(--bg-card); padding: 0.3rem 0.8rem;
		border-radius: 12px; font-size: 0.7rem; font-weight: 700;
		display: flex; align-items: center; gap: 0.4rem;
	}
	.user-avatar {
		width: 48px; height: 48px; background: rgba(0,0,0,0.05); border-radius: 50%;
		display: flex; align-items: center; justify-content: center; color: var(--text-main);
	}

	/* V3 Modern Switches Layout Styles */
	.v3-header { flex-wrap: wrap; background: rgba(0,0,0,0.02); padding: 0.75rem 1.5rem; border-bottom: 1px solid rgba(0,0,0,0.05); display: flex; align-items: center; gap: 1.5rem; }
	.v3-user-info { flex: 1; min-width: 10rem; }
	.v3-user-info h3 { margin: 0; font-size: 1.05rem; word-break: break-all; }
	.v3-user-info code { opacity: 0.8; font-size: 0.85rem; }
	.v3-projects { display: flex; flex-direction: column; }
	.v3-project-row { display: flex; border-bottom: 1px solid rgba(0,0,0,0.03); padding: 1.5rem 2rem; gap: 3rem; }
	.v3-project-row:last-child { border-bottom: none; }
	.v3-empty { padding: 2rem; opacity: 0.5; text-align: center; }
	.v3-left { width: 320px; display: flex; flex-direction: column; gap: 1rem; }
	.v3-project-title { display: flex; justify-content: space-between; align-items: center; font-size: 1.1rem; }
		.v3-right { flex: 1; display: flex; gap: 3rem; }
	.v3-switch-group { display: flex; flex-direction: column; gap: 1rem; flex: 1; }
	.v3-group-label { font-size: 0.8rem; text-transform: uppercase; opacity: 0.6; font-weight: 700; }

	.unsaved-badge {
		color: #f97316;
		font-size: 0.85rem;
		font-weight: 600;
		animation: pulse 2s infinite;
	}

	@keyframes pulse {
		0% { opacity: 0.6; }
		50% { opacity: 1; }
		100% { opacity: 0.6; }
	}

	/* Common UI Elements */
	.btn-save-small { 
		background: #e2e8f0; 
		color: #94a3b8; 
		border: none; 
		padding: 0.5rem 1rem; 
		border-radius: 8px; 
		cursor: not-allowed; 
		font-weight: 600; 
		font-size: 0.9rem; 
		display: flex; 
		align-items: center; 
		gap: 0.5rem; 
		transition: all 0.2s; 
		opacity: 0.7; 
	}
	.btn-save-small.is-active { 
		background: #047857 !important; 
		color: white;
		opacity: 1; 
		cursor: pointer; 
		box-shadow: 0 4px 12px rgba(16, 185, 129, 0.2); 
	}
	.btn-save-small.is-active:hover { transform: translateY(-1px); box-shadow: 0 6px 15px rgba(16, 185, 129, 0.3); }

	.btn-icon { background: none; border: none; color: #ef4444; cursor: pointer; padding: 0.2rem; border-radius: 4px; display: flex; align-items: center; justify-content: center; }
	.btn-icon:hover { background: rgba(239,68,68,0.1); }
	.btn-delete-full { background: rgba(239,68,68,0.1); color: #ef4444; border: none; width: 40px; height: 40px; border-radius: 10px; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s; }
	.btn-delete-full:hover { background: #dc2626; color: white; }
	.loader { width: 48px; height: 48px; border: 4px solid var(--color-ocean); border-bottom-color: transparent; border-radius: 50%; animation: rotation 1s linear infinite; }
	@keyframes rotation { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }

	/* Modal Delete Confirmation */
	.modal-overlay {
		position: fixed; top: 0; left: 0; width: 100%; height: 100%;
		background: rgba(0,0,0,0.6); backdrop-filter: blur(4px);
		display: flex; align-items: center; justify-content: center;
		z-index: 1000; padding: 20px;
		border: none;
		cursor: pointer;
	}
	.delete-modal {
		background: var(--bg-card); border-radius: 24px; padding: 2.5rem;
		max-width: 500px; width: 100%; box-shadow: 0 30px 60px rgba(0,0,0,0.4);
		display: flex; flex-direction: column; gap: 1.5rem;
		color: var(--text-main);
		text-align: left;
		cursor: default;
	}
	.modal-header { display: flex; align-items: center; gap: 1rem; color: #ef4444; font-size: 1.5rem; font-family: var(--font-heading); }
	.delete-input {
		padding: 1rem; border-radius: 12px; border: 2px solid var(--color-border);
		background: transparent; color: var(--text-main);
		outline: none; transition: all 0.2s; font-size: 1.1rem; text-align: center;
	}
	.delete-input:focus { border-color: #ef4444; }
	.modal-footer { display: flex; gap: 1rem; margin-top: 1rem; }
	.btn-cancel-modal { flex: 1; padding: 1rem; border-radius: 14px; border: var(--hairline-width) solid var(--color-border); background: var(--bg-card); color: var(--text-main); cursor: pointer; font-weight: 600; }
	.btn-confirm-delete {
		flex: 1; padding: 1rem; border-radius: 14px; border: none;
		background: rgba(160, 174, 192, 0.2); color: #a0aec0; cursor: not-allowed;
		font-weight: 700; transition: all 0.2s;
	}
	.btn-confirm-delete.is-ready { background: #dc2626; color: white; cursor: pointer; box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3); }

	/* Add user modal */
	.add-modal {
		background: var(--bg-card); border-radius: 24px; padding: 2.5rem;
		max-width: 480px; width: 100%; box-shadow: 0 30px 60px rgba(0,0,0,0.4);
		display: flex; flex-direction: column; gap: 1.25rem;
		color: var(--text-main); text-align: left; cursor: default;
		/* Форма вища за екран: без власної прокрутки заголовок і кнопка
		   «Надати доступ» лишалися за його краями. 40px — поля `.modal-overlay`. */
		max-height: calc(100dvh - 40px); overflow-y: auto; overscroll-behavior: contain;
	}
	.add-modal-close {
		margin-left: auto; background: none; border: none; color: var(--text-main);
		opacity: 0.5; cursor: pointer; display: flex; align-items: center; padding: 0.25rem;
		border-radius: 6px;
	}
	.add-modal-close:hover { opacity: 1; }
	.add-form-body { display: flex; flex-direction: column; gap: 0.6rem; }
	.add-label { font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.8; margin-top: 0.5rem; }
	.add-input {
		padding: 0.75rem 1rem; border-radius: 12px; border: 2px solid var(--color-border);
		background: transparent; color: var(--text-main); outline: none;
		font-size: 1rem; transition: border-color 0.15s; width: 100%; box-sizing: border-box;
	}
	.add-input:focus { border-color: var(--accent-primary, #2196ba); }
		.add-perms { display: flex; flex-direction: column; gap: 0.75rem; padding: 0.5rem 0; }

	/* Users page header */
	.uh-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 1.5rem;
		gap: 1rem;
	}
	.uh-title-group {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.uh-title {
		font-family: var(--font-heading);
		color: var(--text-title);
		font-size: 1.8rem;
		margin: 0 0 0.2rem;
	}
	.uh-subtitle {
		margin: 0;
		opacity: 0.8;
		font-size: 0.95rem;
	}
	.uh-count {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 28px;
		height: 28px;
		padding: 0 8px;
		background: var(--accent-primary);
		color: var(--text-on-accent);
		border-radius: 20px;
		font-size: 0.8rem;
		font-weight: 700;
		flex-shrink: 0;
	}
	.uh-actions {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.uh-grant-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.55rem 1.2rem;
		border-radius: 14px;
		background: var(--accent-primary);
		color: var(--text-on-accent);
		border: none;
		font-size: 0.9rem;
		font-weight: 700;
		cursor: pointer;
		transition: opacity 0.15s, transform 0.15s;
		white-space: nowrap;
	}
	.uh-grant-btn:hover { opacity: 0.88; transform: translateY(-1px); }

	@media (max-width: 900px) {
		.v3-project-row { flex-direction: column; gap: 1.5rem; }
		.v3-left { width: 100%; }
		.v3-right { flex-direction: column; gap: 1.5rem; }
	}
	@media (max-width: 640px) {
		.uh-subtitle { display: none; }
		.uh-title { font-size: 1.35rem; }
		.uh-title-group { gap: 0.65rem; }
		.uh-grant-label { display: none; }
		.uh-grant-btn { width: 44px; height: 44px; padding: 0; border-radius: 50%; justify-content: center; }
	}
</style>