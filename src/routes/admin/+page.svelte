<script lang="ts">
	import { authService } from '#lib/controllers/auth.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { signOut } from 'firebase/auth';
	import { auth } from '#lib/firebase/config';
	import { canManageSubmissions as hasSubmissionsAccess, canViewGraduateContacts } from '#lib/services/userProfile';
	import { t } from 'svelte-i18n';

	$effect(() => {
		if (!authService.loading && !authService.isAuthenticated) {
			goto(resolve('/admin/login'));
		}
	});

	async function handleLogout() {
		await signOut(auth);
		goto(resolve('/'));
	}

	const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';

	const permissions = $derived(authService.profile?.projects?.[PROJECT_ID]?.permissions);
	const isSuperAdmin = $derived(authService.profile?.isSuperAdmin === true);

	const canManageArticles = $derived(isSuperAdmin || permissions?.canCreateArticles || permissions?.canEditArticles || permissions?.canDeleteArticles);
	const canManagePages = $derived(isSuperAdmin || permissions?.canCreatePages || permissions?.canEditPages || permissions?.canDeletePages);
	const canManageContent = $derived(canManageArticles || canManagePages);
	const canManageSettings = $derived(isSuperAdmin || permissions?.canManageSettings);
	const canManageUsers = $derived(isSuperAdmin || permissions?.canManageUsers);
	const canManageSubmissions = $derived(hasSubmissionsAccess(authService.profile, PROJECT_ID));
	const canViewContacts = $derived(canViewGraduateContacts(authService.profile, PROJECT_ID));
</script>

<section class="admin-dashboard container" data-testid="admin-dashboard-section-container">
	{#if authService.loading}
		<p data-testid="admin-dashboard-loading-status">{$t('admin.dashboard.loading')}</p>
	{:else if authService.isAuthenticated}
		<div class="dash-header" data-testid="admin-dashboard-header">
			<h1 class="dash-title" data-testid="admin-dashboard-title">{$t('admin.dashboard.title')}</h1>
			<button onclick={handleLogout} class="btn btn-outline dash-logout" data-testid="admin-logout-btn">{$t('admin.dashboard.logout')}</button>
		</div>

		<div class="dash-grid" data-testid="admin-dashboard-cards-list">
			{#if canManageContent}
				<div style="background: var(--bg-card); padding: 2rem; border-radius: 30px; box-shadow: 0 10px 30px rgba(0,0,0,0.05);" data-testid="admin-content-card-container">
					<h2 style="margin-bottom: 1rem;" data-testid="admin-content-card-title">{$t('admin.dashboard.contentTitle')}</h2>
					<p style="margin-bottom: 1.5rem; opacity: 0.7;" data-testid="admin-content-card-desc-text">{$t('admin.dashboard.contentDesc')}</p>
					<div style="display: flex; gap: 1rem; flex-wrap: wrap;" data-testid="admin-content-card-toolbar">
						<a href={resolve('/admin/content')} class="btn btn-primary" data-testid="admin-content-list-btn">{$t('admin.dashboard.contentListBtn')}</a>
						{#if isSuperAdmin || permissions?.canCreateArticles || permissions?.canCreatePages}
							<a href={resolve('/admin/content/new')} class="btn btn-outline" data-testid="admin-content-add-btn">+ {$t('admin.dashboard.contentAddBtn')}</a>
						{/if}
					</div>
				</div>
			{/if}

			{#if canManageSettings}
				<div style="background: var(--bg-card); padding: 2rem; border-radius: 30px; box-shadow: 0 10px 30px rgba(0,0,0,0.05);" data-testid="admin-settings-card-container">
					<h2 style="margin-bottom: 1rem;" data-testid="admin-settings-card-title">{$t('admin.dashboard.settingsTitle')}</h2>
					<p style="margin-bottom: 1.5rem; opacity: 0.7;" data-testid="admin-settings-card-desc-text">{$t('admin.dashboard.settingsDesc')}</p>
					<a href={resolve('/admin/settings')} class="btn btn-outline" data-testid="admin-settings-btn">{$t('admin.dashboard.settingsBtn')}</a>
				</div>
			{/if}

			{#if canManageUsers}
				<div style="background: var(--bg-card); padding: 2rem; border-radius: 30px; box-shadow: 0 10px 30px rgba(0,0,0,0.05);" data-testid="admin-users-card-container">
					<h2 style="margin-bottom: 1rem;" data-testid="admin-users-card-title">{$t('admin.dashboard.usersTitle')}</h2>
					<p style="margin-bottom: 1.5rem; opacity: 0.7;" data-testid="admin-users-card-desc-text">{$t('admin.dashboard.usersDesc')}</p>
					<a href={resolve('/admin/users')} class="btn btn-outline" data-testid="admin-users-btn">{$t('admin.dashboard.usersBtn')}</a>
				</div>
			{/if}

			{#if canManageSubmissions}
				<div style="background: var(--bg-card); padding: 2rem; border-radius: 30px; box-shadow: 0 10px 30px rgba(0,0,0,0.05);" data-testid="admin-submissions-card-container">
					<h2 style="margin-bottom: 1rem;">Анкети випускників та учнів</h2>
					<p style="margin-bottom: 1.5rem; opacity: 0.7;">Перегляд заявок із сайту, зміна статусу та експорт JSON для профілів.</p>
					<a href={resolve('/admin/submissions')} class="btn btn-primary" data-testid="admin-submissions-btn">Відкрити заявки</a>
				</div>
			{/if}

			{#if canViewContacts}
				<div class="dash-card" data-testid="admin-contacts-card-container">
					<h2>{$t('admin.dashboard.contactsTitle')}</h2>
					<p>{$t('admin.dashboard.contactsDesc')}</p>
					<a href={resolve('/admin/contacts')} class="btn btn-primary" data-testid="admin-contacts-btn">{$t('admin.dashboard.contactsBtn')}</a>
				</div>
			{/if}
		</div>
	{/if}
</section>

<style>
	.admin-dashboard {
		padding: 48px 24px;
	}
	.dash-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 3rem;
		gap: 1rem;
	}
	.dash-title {
		font-family: var(--font-heading);
		color: var(--text-title);
		min-width: 0;
		margin: 0;
	}
	.dash-logout {
		white-space: nowrap;
		flex-shrink: 0;
	}
	.dash-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(480px, 100%), 1fr));
		gap: 2rem;
	}
	.dash-card {
		background: var(--bg-card);
		padding: 2rem;
		border-radius: 30px;
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.05);
	}
	.dash-card h2 {
		margin-bottom: 1rem;
	}
	.dash-card p {
		margin-bottom: 1.5rem;
		opacity: 0.7;
	}
	@media (max-width: 600px) {
		.admin-dashboard { padding: 32px 16px; }
		.dash-title { font-size: 1.6rem; }
	}
</style>
