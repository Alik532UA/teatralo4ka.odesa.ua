<script lang="ts" module>
	export type AdminTab =
		| 'overview'
		| 'stats'
		| 'conflicts'
		| 'teachers'
		| 'groups'
		| 'assignments'
		| 'import'
		| 'audit'
		| 'security'
		| 'settings'
		| 'tools';
</script>

<script lang="ts">
	/**
	 * Шапка адмінки рейтингів — замість шапки й підвалу сайту, як в адмінці сайту
	 * (`components/admin/AdminNav`).
	 */
	import { resolve } from '$app/paths';
	import {
		ArrowLeft,
		CalendarCog,
		ExternalLink,
		FileUp,
		History,
		LayoutDashboard,
		Link2,
		ListChecks,
		LogOut,
		RefreshCw,
		Shield,
		TriangleAlert,
		Users,
		UsersRound,
		Wrench
	} from '@lucide/svelte';
	import BackendSwitch from '../components/BackendSwitch.svelte';

	interface Props {
		activeTab: AdminTab;
		semester: 1 | 2;
		isAdmin: boolean;
		ontab: (tab: AdminTab) => void;
		onsemester: (semester: 1 | 2) => void;
		onrefresh: () => void;
		onlogout: () => void;
		/** Адресу прихованого розділу знає лише його маршрут, а не компонент. */
		backHref: string;
	}
	let { activeTab, semester, isAdmin, ontab, onsemester, onrefresh, onlogout, backHref }: Props = $props();

	const TABS: Array<{ id: AdminTab; label: string; icon: typeof Users }> = [
		{ id: 'overview', label: 'Огляд', icon: LayoutDashboard },
		{ id: 'stats', label: 'Заповнення', icon: ListChecks },
		{ id: 'conflicts', label: 'Суперечності', icon: TriangleAlert },
		{ id: 'teachers', label: 'Викладачі й PIN', icon: Users },
		{ id: 'groups', label: 'Групи й учні', icon: UsersRound },
		{ id: 'assignments', label: 'Призначення', icon: Link2 },
		{ id: 'import', label: 'Імпорт', icon: FileUp },
		{ id: 'audit', label: 'Журнал змін', icon: History },
		{ id: 'security', label: 'Безпека', icon: Shield },
		{ id: 'settings', label: 'Налаштування року', icon: CalendarCog },
		{ id: 'tools', label: 'Інструменти', icon: Wrench }
	];
</script>

<header class="rt-admin-bar rt-no-print" data-testid="ratings-admin-header">
	<BackendSwitch />

	<div class="rt-admin-bar__top">
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- адресу вже пропущено через resolve() у маршруті -->
		<a class="rt-admin-bar__link" href={backHref} data-testid="ratings-admin-back-link">
			<ArrowLeft size={17} aria-hidden="true" />
			<span class="rt-admin-bar__label">Рейтинги</span>
		</a>
		<h1 class="rt-admin-bar__brand" data-testid="ratings-admin-title">Адмінка рейтингів</h1>

		<div class="rt-admin-bar__end">
			{#if isAdmin}
				{#each [1, 2] as const as value (value)}
					<button
						type="button"
						class="rt-admin-bar__link"
						aria-pressed={semester === value}
						data-testid="ratings-admin-sem-{value}-btn"
						onclick={() => onsemester(value)}
					>
						{value === 1 ? 'I' : 'II'} сем.
					</button>
				{/each}
				<button type="button" class="rt-admin-bar__link" data-testid="ratings-admin-refresh-btn" onclick={onrefresh}>
					<RefreshCw size={17} aria-hidden="true" />
					<span class="rt-admin-bar__label">Оновити</span>
				</button>
			{/if}
			<a class="rt-admin-bar__link" href={resolve('/')} data-testid="ratings-admin-site-link">
				<ExternalLink size={17} aria-hidden="true" />
				<span class="rt-admin-bar__label">На сайт</span>
			</a>
			{#if isAdmin}
				<button type="button" class="rt-admin-bar__link" data-testid="ratings-admin-logout-btn" onclick={onlogout}>
					<LogOut size={17} aria-hidden="true" />
					<span class="rt-admin-bar__label">Вийти</span>
				</button>
			{/if}
		</div>
	</div>

	{#if isAdmin}
		<nav class="rt-admin-bar__tabs" aria-label="Меню адмін-панелі" data-testid="ratings-admin-nav">
			{#each TABS as tab (tab.id)}
				{@const Icon = tab.icon}
				<button
					type="button"
					class="rt-admin-bar__link"
					aria-current={activeTab === tab.id ? 'page' : undefined}
					data-testid="ratings-admin-tab-{tab.id}-btn"
					onclick={() => ontab(tab.id)}
				>
					<Icon size={17} aria-hidden="true" />
					<span>{tab.label}</span>
				</button>
			{/each}
		</nav>
	{/if}
</header>

<style>
	/* Шапка й підвал сайту тут лише накривають робочі кнопки. */
	:global(body .app:has(.rt-admin-bar) > :is(header, footer, .footer-spacer, .header-blur-layer)) {
		display: none;
	}
	:global(body .app:has(.rt-admin-bar) main) {
		padding-top: var(--ticker-height, 0px);
	}

	.rt-admin-bar {
		position: sticky;
		top: var(--ticker-height, 0px);
		z-index: 90;
		background: var(--bg-card);
		border-bottom: var(--hairline-width) solid var(--border-main);
	}
	.rt-admin-bar__top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.75rem;
		padding: 0.25rem clamp(0.5rem, 3vw, 2rem);
	}
	.rt-admin-bar__brand {
		margin: 0;
		font-size: 1rem;
		line-height: 1.2;
	}
	.rt-admin-bar__end {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin-left: auto;
	}
	.rt-admin-bar__tabs {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.25rem;
		padding: 0 clamp(0.5rem, 3vw, 2rem) 0.35rem;
	}
	.rt-admin-bar__link {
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
	.rt-admin-bar__link:hover {
		background: color-mix(in srgb, var(--accent-primary) 14%, transparent);
	}
	.rt-admin-bar__link[aria-current='page'],
	.rt-admin-bar__link[aria-pressed='true'] {
		background: var(--accent-primary);
		color: var(--text-on-accent);
	}
	@media (max-width: 900px) {
		/* Вкладки — одним рядом, що гортається: інакше шапка займає пів екрана. */
		.rt-admin-bar__tabs {
			flex-wrap: nowrap;
			justify-content: flex-start;
			overflow-x: auto;
			scrollbar-width: none;
		}
		/* Підпис лишається доступним для читалок — схований лише від очей. */
		.rt-admin-bar__brand,
		.rt-admin-bar__label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.rt-admin-bar__link {
			position: relative;
			padding: 0 0.6rem;
		}
	}
</style>
