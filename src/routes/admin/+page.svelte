<script lang="ts">
	import { authService } from '#lib/controllers/auth.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { BookUser, FileText, Inbox, Plus, Settings, Users } from '@lucide/svelte';
	import { adminSections, type AdminSectionId } from '#lib/services/adminSections';
	import { countNewSubmissions } from '#lib/services/submissions';
	import { t } from 'svelte-i18n';

	$effect(() => {
		if (!authService.loading && !authService.isAuthenticated) {
			goto(resolve('/admin/login'));
		}
	});

	const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';
	const ICONS: Record<AdminSectionId, typeof Inbox> = {
		submissions: Inbox,
		content: FileText,
		settings: Settings,
		contacts: BookUser,
		users: Users
	};
	const CARDS: Record<AdminSectionId, { title: string; desc: string; btn: string }> = {
		submissions: {
			title: 'admin.dashboard.submissionsTitle',
			desc: 'admin.dashboard.submissionsDesc',
			btn: 'admin.dashboard.submissionsBtn'
		},
		content: {
			title: 'admin.dashboard.contentTitle',
			desc: 'admin.dashboard.contentDesc',
			btn: 'admin.dashboard.contentListBtn'
		},
		settings: {
			title: 'admin.dashboard.settingsTitle',
			desc: 'admin.dashboard.settingsDesc',
			btn: 'admin.dashboard.settingsBtn'
		},
		contacts: {
			title: 'admin.dashboard.contactsTitle',
			desc: 'admin.dashboard.contactsDesc',
			btn: 'admin.dashboard.contactsBtn'
		},
		users: {
			title: 'admin.dashboard.usersTitle',
			desc: 'admin.dashboard.usersDesc',
			btn: 'admin.dashboard.usersBtn'
		}
	};

	const sections = $derived(adminSections(authService.profile, PROJECT_ID));
	const permissions = $derived(authService.profile?.projects?.[PROJECT_ID]?.permissions);
	const canCreate = $derived(
		authService.profile?.isSuperAdmin === true ||
			Boolean(permissions?.canCreateArticles || permissions?.canCreatePages)
	);

	/** `null` — ще не знаємо або не змогли дізнатися; тоді лічильника просто немає. */
	let newCount = $state<number | null>(null);

	$effect(() => {
		if (!sections.some((s) => s.id === 'submissions')) return;
		countNewSubmissions()
			.then((n) => (newCount = n))
			.catch(() => (newCount = null));
	});
</script>

<section class="admin-dashboard admin-page container" data-testid="admin-dashboard-section-container">
	{#if authService.loading}
		<p data-testid="admin-dashboard-loading-status">{$t('admin.dashboard.loading')}</p>
	{:else if authService.isAuthenticated}
		<h1 class="dash-title" data-testid="admin-dashboard-title">{$t('admin.dashboard.title')}</h1>

		<ul class="dash-grid" data-testid="admin-dashboard-cards-list">
			{#each sections as section, i (section.id)}
				{@const Icon = ICONS[section.id]}
				{@const card = CARDS[section.id]}
				<li class="dash-card" data-testid={`admin-${section.id}-card-container`}>
					<h2 class="dash-card__title" data-testid={`admin-${section.id}-card-title`}>
						<Icon size={22} aria-hidden="true" />
						<span>{$t(card.title)}</span>
						{#if section.id === 'submissions' && newCount}
							<span class="dash-card__count" data-testid="admin-submissions-card-count">
								{$t('admin.dashboard.newCount', { values: { count: newCount >= 100 ? '100+' : newCount } })}
							</span>
						{/if}
					</h2>
					<p class="dash-card__desc">{$t(card.desc)}</p>
					<div class="dash-card__actions">
						<a href={resolve(section.path)} class="btn {i === 0 ? 'btn-primary' : 'btn-outline'}" data-testid={`admin-${section.id}-open-btn`}>
							{$t(card.btn)}
						</a>
						{#if section.id === 'content' && canCreate}
							<a href={resolve('/admin/content/new')} class="btn btn-outline" data-testid="admin-content-add-btn">
								<Plus size={16} aria-hidden="true" />
								{$t('admin.dashboard.contentAddBtn')}
							</a>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.dash-title {
		font-family: var(--font-heading);
		color: var(--text-title);
		margin: 0 0 1.5rem;
	}
	.dash-grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));
		gap: 1rem;
	}
	.dash-card {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		background: var(--bg-card);
		padding: 1.25rem;
		border-radius: 20px;
		border: var(--hairline-width) solid var(--border-main);
	}
	.dash-card__title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6rem;
		margin: 0;
		font-size: 1.2rem;
	}
	.dash-card__count {
		margin-left: auto;
		padding: 0.2rem 0.7rem;
		border-radius: var(--radius-full);
		background: var(--accent-primary);
		color: var(--text-on-accent);
		font-size: 0.8rem;
		font-weight: 800;
	}
	.dash-card__desc {
		margin: 0;
		color: var(--color-muted-text);
		flex: 1;
	}
	.dash-card__actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}
	.dash-card__actions .btn {
		padding: 0.6rem 1.25rem;
		white-space: normal;
		text-align: center;
	}
</style>
