<script lang="ts">
	import { onMount } from 'svelte';
	import { signInWithEmailAndPassword } from 'firebase/auth';
	import { resolve } from '$app/paths';
	import { getRatingsFirebase } from '#lib/ratings/firebase/client';
	import { RatingsSession } from '#lib/ratings/state/session.svelte';
	import { AdminRatingsStore } from '#lib/ratings/admin/adminStore.svelte';
	import AdminBar, { type AdminTab } from '#lib/ratings/admin/AdminBar.svelte';
	import AdminAssignments from '#lib/ratings/admin/AdminAssignments.svelte';
	import AdminAuditAndSecurity from '#lib/ratings/admin/AdminAuditAndSecurity.svelte';
	import AdminConflicts from '#lib/ratings/admin/AdminConflicts.svelte';
	import AdminGroups from '#lib/ratings/admin/AdminGroups.svelte';
	import AdminOverview from '#lib/ratings/admin/AdminOverview.svelte';
	import AdminSettingsAndTools from '#lib/ratings/admin/AdminSettingsAndTools.svelte';
	import AdminStats from '#lib/ratings/admin/AdminStats.svelte';
	import AdminImport from '#lib/ratings/admin/AdminImport.svelte';
	import AdminTeachers from '#lib/ratings/admin/AdminTeachers.svelte';


	const session = new RatingsSession();
	const admin = new AdminRatingsStore();

	let email = $state('');
	let password = $state('');
	let authErr = $state<string | null>(null);
	let activeTab = $state<AdminTab>('overview');
	let semester = $state<1 | 2>(1);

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

<AdminBar
	{activeTab}
	{semester}
	isAdmin={session.isAdmin}
	backHref={resolve('/ratings')}
	ontab={(tab) => (activeTab = tab)}
	onsemester={(value) => (semester = value)}
	onrefresh={() => admin.loadAll()}
	onlogout={async () => {
		admin.clear();
		await session.logout();
	}}
/>

<div class="rt-shell">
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
	{#if admin.error}<p class="rt-banner rt-banner--err" role="alert">{admin.error}</p>{/if}

	{#if admin.loading && admin.groups.length === 0}
		<p class="rt-muted">Завантаження даних…</p>
	{:else if activeTab === 'overview'}
		<AdminOverview {admin} {semester} />
	{:else if activeTab === 'stats'}
		<AdminStats {admin} {semester} />
	{:else if activeTab === 'conflicts'}
		<AdminConflicts {admin} />
	{:else if activeTab === 'import'}
		<AdminImport {admin} />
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
</div>
