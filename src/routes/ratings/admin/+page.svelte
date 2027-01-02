<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { browser } from '$app/env';
	import { signInWithEmailAndPassword } from 'firebase/auth';
	import { resolve } from '$app/paths';
	import { getRatingsFirebase } from '#lib/ratings/firebase/client';
	import { RatingsSession } from '#lib/ratings/state/session.svelte';
	import { AdminRatingsStore } from '#lib/ratings/admin/adminStore.svelte';
	import AdminBar from '#lib/ratings/admin/AdminBar.svelte';
	import { changeView, readView, viewQuery, type AdminView } from '#lib/ratings/admin/adminView';
	import { semesterByDate, type YearSemesters } from '#lib/ratings/admin/years';
	import AdminAssignments from '#lib/ratings/admin/AdminAssignments.svelte';
	import AdminAuditAndSecurity from '#lib/ratings/admin/AdminAuditAndSecurity.svelte';
	import AdminConflicts from '#lib/ratings/admin/AdminConflicts.svelte';
	import AdminGroups from '#lib/ratings/admin/AdminGroups.svelte';
	import AdminOverview from '#lib/ratings/admin/AdminOverview.svelte';
	import AdminSettingsAndTools from '#lib/ratings/admin/AdminSettingsAndTools.svelte';
	import AdminStats from '#lib/ratings/admin/AdminStats.svelte';
	import AdminImport from '#lib/ratings/admin/AdminImport.svelte';
	import AdminTeachers from '#lib/ratings/admin/AdminTeachers.svelte';
	import AdminYears from '#lib/ratings/admin/AdminYears.svelte';


	const session = new RatingsSession();
	const admin = new AdminRatingsStore();

	let email = $state('');
	let password = $state('');
	let authErr = $state<string | null>(null);
	const view = $derived(readView(browser ? page.url.search : ''));
	const yearParam = $derived(view.year);
	const semester = $derived(
		view.sem ?? semesterByDate(admin.yearDoc?.semesters as YearSemesters | undefined, new Date().toLocaleDateString('sv-SE'))
	);
	const badges = $derived({
		conflicts: admin.conflicts.filter((c) => c.state === 'open').length,
		assignments: admin.assignments.filter((a) => a.status === 'pending').length,
		teachers: admin.teachers.filter((t) => t.active && !t.hasPin).length
	});

	/** Перехід між вкладками лишає слід в історії, вибір усередині вкладки — ні. */
	function go(patch: Partial<AdminView>) {
		const next = changeView(view, patch);
		const replace = next.tab === view.tab && next.year === view.year;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- той самий маршрут, міняється лише запит
		void goto(page.url.pathname + viewQuery(next), { replace, reset: false });
		if (next.tab !== view.tab) window.scrollTo(0, 0);
	}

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
		const year = yearParam;
		if (!session.isAdmin) return;
		untrack(() => {
			admin.requestedYear = year;
			void admin.loadAll();
		});
	});

	onMount(() => session.start());
</script>

<svelte:head>
	<title>Адмін-панель рейтингів | Одеська театральна школа</title>
</svelte:head>

<AdminBar
	activeTab={view.tab}
	{semester}
	isAdmin={session.isAdmin}
	years={admin.years}
	yearId={admin.yearId}
	currentYearId={admin.currentYearId}
	loading={admin.loading}
	{badges}
	backHref={resolve('/ratings')}
	ontab={(tab) => go({ tab })}
	onsemester={(sem) => go({ sem })}
	onyear={(year) => go(year ? { year, group: null } : { tab: 'settings', view: 'newyear' })}
	onrefresh={() => admin.loadAll()}
	onlogout={async () => {
		admin.clear();
		await session.logout();
	}}
/>

<div class="rt-shell rt-shell--wide">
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
	{:else if view.tab === 'overview'}
		<AdminOverview {admin} {semester} onview={go} />
	{:else if view.tab === 'stats'}
		<AdminStats {admin} {semester} />
	{:else if view.tab === 'conflicts'}
		<AdminConflicts {admin} {view} onview={go} />
	{:else if view.tab === 'import'}
		<AdminImport {admin} />
	{:else if view.tab === 'teachers'}
		<AdminTeachers {admin} {view} onview={go} loginUrl={browser ? location.origin + resolve('/ratings') : ''} />
	{:else if view.tab === 'groups'}
		<AdminGroups {admin} {view} onview={go} />
	{:else if view.tab === 'assignments'}
		<AdminAssignments {admin} />
	{:else if view.tab === 'audit'}
		<AdminAuditAndSecurity {admin} mode="audit" />
	{:else if view.tab === 'security'}
		<AdminAuditAndSecurity {admin} mode="security" />
	{:else if view.tab === 'settings'}
		<AdminYears {admin} {view} onview={go} />
		<AdminSettingsAndTools {admin} mode="settings" />
	{:else}
		<AdminSettingsAndTools {admin} mode="tools" />
	{/if}
{/if}
</div>
