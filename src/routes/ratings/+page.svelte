<script lang="ts">
	import { onMount } from 'svelte';
	import { pushState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { storage } from '#lib/services/storage';
	import CardsView from '#lib/ratings/components/CardsView.svelte';
	import ChooseGroupsView from '#lib/ratings/components/ChooseGroupsView.svelte';
	import ConfirmProfileView from '#lib/ratings/components/ConfirmProfileView.svelte';
	import GroupStudentsView from '#lib/ratings/components/GroupStudentsView.svelte';
	import LoginView from '#lib/ratings/components/LoginView.svelte';
	import MyGroupsView from '#lib/ratings/components/MyGroupsView.svelte';
	import StudentCardView from '#lib/ratings/components/StudentCardView.svelte';
	import SyncIndicator from '#lib/ratings/components/SyncIndicator.svelte';
	import type { Semester } from '#lib/ratings/core';
	import { TeacherDataStore } from '#lib/ratings/state/data.svelte';
	import { RatingsSession } from '#lib/ratings/state/session.svelte';
	import { SyncController } from '#lib/ratings/state/sync.svelte';

	type ViewKind = 'groups' | 'choose-groups' | 'group' | 'student' | 'cards';

	const session = new RatingsSession();
	const sync = new SyncController();
	const store = new TeacherDataStore();

	let view = $state<ViewKind>('groups');
	let groupId = $state('');
	let studentId = $state('');
	let semester = $state<Semester | 'year'>(1);
	let viewMode = $state<'student' | 'table'>('student');
	let confirmLogoutOpen = $state(false);

	const activeGroup = $derived(store.groups.find((g) => g.id === groupId) ?? null);
	const numericSem = $derived<Semester>(semester === 'year' ? 2 : semester);

	function readUrlState() {
		if (typeof window === 'undefined') return;
		const sp = new URLSearchParams(window.location.search);
		const v = sp.get('v');
		view = v === 'group' || v === 'student' || v === 'cards' || v === 'choose-groups' ? v : 'groups';
		groupId = sp.get('g') ?? '';
		studentId = sp.get('s') ?? '';
		const sem = sp.get('sem');
		semester = sem === '2' ? 2 : sem === 'year' ? 'year' : 1;
	}

	function navigate(nextView: ViewKind, opts: { g?: string; s?: string; sem?: Semester | 'year' } = {}) {
		view = nextView;
		if (opts.g !== undefined) groupId = opts.g;
		if (opts.s !== undefined) studentId = opts.s;
		if (opts.sem !== undefined) semester = opts.sem;
		const sp = new URLSearchParams();
		sp.set('v', view);
		if (groupId && view !== 'groups' && view !== 'choose-groups') sp.set('g', groupId);
		if (studentId && view === 'student') sp.set('s', studentId);
		sp.set('sem', String(semester));
		pushState(`?${sp.toString()}`, {});
	}

	$effect(() => {
		if (session.tid && groupId) {
			store.subscribeGroup(groupId, session.tid);
		}
	});

	function setMode(m: 'student' | 'table') {
		viewMode = m;
		storage.set('ratings_view_mode', m);
	}

	function requestLogout() {
		if (sync.pendingCount > 0) {
			confirmLogoutOpen = true;
			return;
		}
		void performLogout();
	}

	async function performLogout() {
		confirmLogoutOpen = false;
		store.unsubscribeAll();
		await sync.setActiveTeacher(null);
		await session.logout();
		navigate('groups', { g: '', s: '' });
	}

	onMount(() => {
		viewMode = storage.get('ratings_view_mode') === 'table' ? 'table' : 'student';
		readUrlState();
		const onPop = () => readUrlState();
		window.addEventListener('popstate', onPop);

		let unmounted = false;
		let stopSync: (() => void) | undefined;
		void sync.init().then((fn) => {
			if (unmounted) fn();
			else stopSync = fn;
		});

		const stopAuth = session.start((tid) => {
			void sync.setActiveTeacher(tid);
			if (tid) {
				store.subscribeTeacher(tid);
			} else {
				store.unsubscribeAll();
			}
		});

		return () => {
			unmounted = true;
			window.removeEventListener('popstate', onPop);
			stopSync?.();
			stopAuth();
			store.unsubscribeAll();
		};
	});
</script>

<svelte:head>
	<title>Рейтингові оцінки | Одеська театральна школа</title>
</svelte:head>

<header class="rt-header" data-testid="ratings-header">
	<div class="rt-row">
		<h1 class="rt-title" data-testid="ratings-page-title">Рейтингові оцінки</h1>
		{#if session.tid && session.profile}
			<span class="rt-muted" data-testid="ratings-active-teacher-value">{session.profile.shortName}</span>
		{/if}
	</div>
	<div class="rt-row">
		{#if session.tid}
			<SyncIndicator {sync} />
			<button type="button" class="rt-btn rt-btn--ghost" data-testid="ratings-logout-btn" onclick={requestLogout}>
				Вийти
			</button>
		{:else}
			<a class="rt-link" href={resolve('/ratings/admin')} data-testid="ratings-admin-link">Адмін</a>
		{/if}
	</div>
</header>

{#if !session.offlineSupported}
	<div class="rt-banner rt-banner--warn" data-testid="ratings-no-offline-banner">
		Ваш браузер працює без локального сховища (офлайн-режим недоступний).
	</div>
{/if}

{#if store.error}
	<div class="rt-banner rt-banner--err" role="alert" data-testid="ratings-store-error">
		{store.error}
	</div>
{/if}

{#if confirmLogoutOpen}
	<div class="rt-card rt-banner--warn" role="alertdialog" aria-labelledby="logout-guard-title" data-testid="ratings-logout-guard-modal">
		<strong id="logout-guard-title">Є {sync.pendingCount} незбережених змін.</strong>
		<p>Зачекайте зʼєднання або вийдіть і залиште їх на цьому пристрої (вони не підуть під чужим входом).</p>
		<div class="rt-row">
			<button type="button" class="rt-btn rt-btn--primary" data-testid="ratings-logout-stay-btn" onclick={() => (confirmLogoutOpen = false)}>
				Лишитися
			</button>
			<button type="button" class="rt-btn rt-btn--danger" data-testid="ratings-logout-confirm-btn" onclick={performLogout}>
				Усе одно вийти
			</button>
		</div>
	</div>
{/if}

{#if !session.ready}
	<p class="rt-muted" data-testid="ratings-loading-spinner">Завантаження…</p>
{:else if !session.tid}
	<LoginView {session} onSuccess={() => navigate('groups')} />
{:else if !session.profile}
	{#if session.profileError}
		<div class="rt-card rt-stack" data-testid="ratings-profile-load-error">
			<p class="rt-banner rt-banner--err" role="alert" style="margin:0;">{session.profileError}</p>
			<button type="button" class="rt-btn rt-btn--primary" data-testid="ratings-profile-retry-btn" onclick={() => session.retryProfile()}>
				Спробувати ще раз
			</button>
		</div>
	{:else}
		<p class="rt-muted" data-testid="ratings-profile-loading-spinner">Завантаження профілю…</p>
	{/if}
{:else if !session.profile.profileConfirmedAt}
	<ConfirmProfileView {session} {store} onConfirmed={() => navigate('choose-groups')} />
{:else if view === 'choose-groups'}
	<ChooseGroupsView {session} {store} onDone={() => navigate('groups')} />
{:else if view === 'cards' && activeGroup}
	<CardsView
		group={activeGroup}
		tid={session.tid}
		{semester}
		{store}
		{sync}
		onBack={() => navigate('group', { g: activeGroup.id })}
	/>
{:else if view === 'student' && activeGroup && studentId}
	<StudentCardView
		group={activeGroup}
		{studentId}
		tid={session.tid}
		semester={numericSem}
		{store}
		{sync}
		serverClock={() => session.adjustedNow()}
		onBack={() => navigate('group', { g: activeGroup.id })}
		onSelectStudent={(sid) => navigate('student', { g: activeGroup.id, s: sid })}
		onSemester={(s) => navigate('student', { g: activeGroup.id, s: studentId, sem: s })}
	/>
{:else if view === 'group' && activeGroup}
	<GroupStudentsView
		group={activeGroup}
		tid={session.tid}
		semester={numericSem}
		{viewMode}
		{store}
		{sync}
		serverClock={() => session.adjustedNow()}
		onBack={() => navigate('groups')}
		onSemester={(s) => navigate('group', { g: activeGroup.id, sem: s })}
		onViewMode={setMode}
		onOpenStudent={(sid) => navigate('student', { g: activeGroup.id, s: sid, sem: numericSem })}
		onOpenCards={() => navigate('cards', { g: activeGroup.id, sem: semester })}
	/>
{:else}
	<MyGroupsView
		{store}
		tid={session.tid}
		{semester}
		onSemester={(s) => navigate('groups', { sem: s })}
		onOpenGroup={(g) => navigate('group', { g: g.id, sem: semester === 'year' ? 1 : semester })}
		onEditGroups={() => navigate('choose-groups')}
	/>
{/if}
