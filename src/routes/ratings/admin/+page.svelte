<script lang="ts">
	import { onMount } from 'svelte';
	import { signInWithEmailAndPassword } from 'firebase/auth';
	import { resolve } from '$app/paths';
	import { getRatingsFirebase } from '#lib/ratings/firebase/client';
	import { RatingsSession } from '#lib/ratings/state/session.svelte';
	import { AdminRatingsStore } from '#lib/ratings/admin/adminStore.svelte';
	import AdminAssignments from '#lib/ratings/admin/AdminAssignments.svelte';
	import AdminAuditAndSecurity from '#lib/ratings/admin/AdminAuditAndSecurity.svelte';
	import AdminConflicts from '#lib/ratings/admin/AdminConflicts.svelte';
	import AdminGroups from '#lib/ratings/admin/AdminGroups.svelte';
	import AdminOverview from '#lib/ratings/admin/AdminOverview.svelte';
	import AdminSettingsAndTools from '#lib/ratings/admin/AdminSettingsAndTools.svelte';
	import AdminStats from '#lib/ratings/admin/AdminStats.svelte';
	import AdminTeachers from '#lib/ratings/admin/AdminTeachers.svelte';

	type Tab = 'overview' | 'stats' | 'conflicts' | 'teachers' | 'groups' | 'assignments' | 'audit' | 'security' | 'settings' | 'tools';

	const session = new RatingsSession();
	const admin = new AdminRatingsStore();

	let email = $state('');
	let password = $state('');
	let authErr = $state<string | null>(null);
	let activeTab = $state<Tab>('overview');
	let semester = $state<1 | 2>(1);

	const MENU: Array<{ id: Tab; label: string }> = [
		{ id: 'overview', label: 'Огляд' },
		{ id: 'stats', label: 'Заповнення' },
		{ id: 'conflicts', label: 'Суперечності' },
		{ id: 'teachers', label: 'Викладачі й PIN' },
		{ id: 'groups', label: 'Групи й учні' },
		{ id: 'assignments', label: 'Призначення' },
		{ id: 'audit', label: 'Журнал змін' },
		{ id: 'security', label: 'Безпека' },
		{ id: 'settings', label: 'Налаштування року' },
		{ id: 'tools', label: 'Інструменти' }
	];

	async function loginAdmin(e: Event) {
		e.preventDefault();
		authErr = null;
		try {
			const { auth } = getRatingsFirebase();
			await signInWithEmailAndPassword(auth, email.trim(), password);
			password = '';
		} catch {
			authErr = 'Невірний логін або пароль.';
		}
	}

	$effect(() => {
		if (session.isAdmin) {
			void admin.loadAll();
		}
	});

	onMount(() => session.start());
</script>

<svelte:head>
	<title>Адмін-панель рейтингів | Одеська театральна школа</title>
</svelte:head>

<header class="rt-header rt-no-print" data-testid="ratings-admin-header">
	<div class="rt-row">
		<a class="rt-link" href={resolve('/ratings')} data-testid="ratings-admin-back-link">← Рейтинги</a>
		<h1 class="rt-title" data-testid="ratings-admin-title">Адмін-панель рейтингів</h1>
	</div>
	{#if session.isAdmin}
		<div class="rt-row">
			<button type="button" class="rt-btn" class:rt-btn--active={semester === 1} data-testid="ratings-admin-sem-1-btn" onclick={() => (semester = 1)}>I сем.</button>
			<button type="button" class="rt-btn" class:rt-btn--active={semester === 2} data-testid="ratings-admin-sem-2-btn" onclick={() => (semester = 2)}>II сем.</button>
			<button type="button" class="rt-btn rt-btn--ghost" data-testid="ratings-admin-refresh-btn" onclick={() => admin.loadAll()}>Оновити</button>
			<button type="button" class="rt-btn rt-btn--ghost" data-testid="ratings-admin-logout-btn" onclick={async () => { admin.clear(); await session.logout(); }}>Вийти</button>
		</div>
	{/if}
</header>

{#if !session.ready}
	<p class="rt-muted">Завантаження…</p>
{:else if !session.isAdmin}
	<form class="rt-card rt-stack" style="max-width:420px;margin:2rem auto;" onsubmit={loginAdmin} data-testid="ratings-admin-login-form">
		<h2 class="rt-title">Вхід адміністратора</h2>
		<label for="rt-admin-email">E-mail</label>
		<input id="rt-admin-email" type="email" class="rt-input" required bind:value={email} data-testid="ratings-admin-email-input" />
		<label for="rt-admin-pass">Пароль</label>
		<input id="rt-admin-pass" type="password" class="rt-input" required bind:value={password} data-testid="ratings-admin-password-input" />
		{#if authErr}<p class="rt-banner rt-banner--err" role="alert">{authErr}</p>{/if}
		<button type="submit" class="rt-btn rt-btn--primary" data-testid="ratings-admin-login-btn">Увійти</button>
	</form>
{:else}
	<nav class="rt-row rt-no-print" style="margin-bottom:1rem;" aria-label="Меню адмін-панелі" data-testid="ratings-admin-nav">
		{#each MENU as item (item.id)}
			<button
				type="button"
				class="rt-btn"
				class:rt-btn--active={activeTab === item.id}
				data-testid="ratings-admin-tab-{item.id}-btn"
				onclick={() => (activeTab = item.id)}
			>{item.label}</button>
		{/each}
	</nav>

	{#if admin.error}<p class="rt-banner rt-banner--err" role="alert">{admin.error}</p>{/if}

	{#if admin.loading && admin.groups.length === 0}
		<p class="rt-muted">Завантаження даних…</p>
	{:else if activeTab === 'overview'}
		<AdminOverview {admin} {semester} />
	{:else if activeTab === 'stats'}
		<AdminStats {admin} {semester} />
	{:else if activeTab === 'conflicts'}
		<AdminConflicts {admin} />
	{:else if activeTab === 'teachers'}
		<AdminTeachers {admin} />
	{:else if activeTab === 'groups'}
		<AdminGroups {admin} />
	{:else if activeTab === 'assignments'}
		<AdminAssignments {admin} />
	{:else if activeTab === 'audit'}
		<AdminAuditAndSecurity {admin} mode="audit" />
	{:else if activeTab === 'security'}
		<AdminAuditAndSecurity {admin} mode="security" />
	{:else if activeTab === 'settings'}
		<AdminSettingsAndTools {admin} mode="settings" />
	{:else}
		<AdminSettingsAndTools {admin} mode="tools" />
	{/if}
{/if}
