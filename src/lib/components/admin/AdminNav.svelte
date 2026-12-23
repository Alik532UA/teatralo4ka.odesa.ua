<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { t } from 'svelte-i18n';
	import { BookUser, ExternalLink, FileText, Inbox, LogOut, Settings, Users } from '@lucide/svelte';
	import { adminSections, type AdminSectionId } from '#lib/services/adminSections';
	import { authService } from '#lib/controllers/auth.svelte';

	let { onLogout }: { onLogout: () => void } = $props();

	const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';
	const ICONS: Record<AdminSectionId, typeof Inbox> = {
		submissions: Inbox,
		content: FileText,
		settings: Settings,
		contacts: BookUser,
		users: Users
	};

	const sections = $derived(
		authService.isAuthorized ? adminSections(authService.profile, PROJECT_ID) : []
	);
	const routeId = $derived(page.route.id ?? '');
</script>

<header class="adm-bar" data-testid="admin-nav-header">
	<a
		class="adm-bar__brand"
		href={resolve('/admin')}
		aria-current={routeId === '/admin' ? 'page' : undefined}
		data-testid="admin-nav-home-link"
	>
		{$t('admin.nav.brand')}
	</a>

	{#if sections.length > 0}
		<nav class="adm-bar__links" aria-label={$t('admin.nav.aria')}>
			{#each sections as section (section.id)}
				{@const Icon = ICONS[section.id]}
				<a
					class="adm-bar__link"
					href={resolve(section.path)}
					aria-current={routeId.startsWith(section.path) ? 'page' : undefined}
					data-testid={`admin-nav-${section.id}-link`}
				>
					<Icon size={17} aria-hidden="true" />
					<span>{$t(section.labelKey)}</span>
				</a>
			{/each}
		</nav>
	{/if}

	<div class="adm-bar__end">
		<a class="adm-bar__link" href={resolve('/')} data-testid="admin-nav-site-link">
			<ExternalLink size={17} aria-hidden="true" />
			<span>{$t('admin.nav.site')}</span>
		</a>
		{#if authService.isAuthenticated}
			<button type="button" class="adm-bar__link" onclick={onLogout} data-testid="admin-logout-btn">
				<LogOut size={17} aria-hidden="true" />
				<span>{$t('admin.dashboard.logout')}</span>
			</button>
		{/if}
	</div>
</header>

<style>
	.adm-bar {
		position: sticky;
		top: var(--ticker-height, 0px);
		z-index: 90;
		display: grid;
		grid-template-columns: auto 1fr auto;
		grid-template-areas: 'brand links end';
		align-items: center;
		gap: 0.25rem 1rem;
		padding: 0.5rem clamp(0.75rem, 3vw, 2rem);
		background: var(--bg-card);
		border-bottom: var(--hairline-width) solid var(--border-main);
	}
	.adm-bar__brand {
		grid-area: brand;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-family: var(--font-heading);
		font-weight: 700;
		color: var(--text-title);
		text-decoration: none;
		white-space: nowrap;
	}
	.adm-bar__links {
		grid-area: links;
		display: flex;
		gap: 0.25rem;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.adm-bar__end {
		grid-area: end;
		display: flex;
		gap: 0.25rem;
	}
	.adm-bar__link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		flex-shrink: 0;
		min-height: 44px;
		min-width: 44px;
		padding: 0 0.75rem;
		border: none;
		border-radius: 12px;
		background: none;
		color: var(--text-main);
		font: inherit;
		font-size: 0.9rem;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
	}
	.adm-bar__link:hover {
		background: color-mix(in srgb, var(--accent-primary) 14%, transparent);
	}
	.adm-bar__link[aria-current='page'] {
		background: var(--accent-primary);
		color: var(--text-on-accent);
	}
	@media (max-width: 900px) {
		.adm-bar {
			grid-template-columns: 1fr auto;
			grid-template-areas:
				'brand end'
				'links links';
		}
		/* Підпис лишається доступним для читалок — схований лише від очей. */
		.adm-bar__end span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.adm-bar__link {
			position: relative;
		}
		.adm-bar__links .adm-bar__link {
			flex: 1 0 auto;
			padding: 0 0.6rem;
			font-size: 0.85rem;
		}
	}
	@media (max-width: 520px) {
		.adm-bar__links {
			gap: 0;
		}
		.adm-bar__links .adm-bar__link {
			flex-direction: column;
			gap: 0.1rem;
			padding: 0.25rem 0.15rem;
			font-size: 0.66rem;
		}
	}
</style>
