<script lang="ts">
	import { t } from 'svelte-i18n';
	import { authService } from '#lib/controllers/auth.svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { tick } from 'svelte';
	import { Loader2, RefreshCw } from '@lucide/svelte';
	import SubmissionAvatar from '#lib/components/admin/SubmissionAvatar.svelte';
	import SubmissionDetail from '#lib/components/admin/SubmissionDetail.svelte';
	import SubmissionsHistoryTab from '#lib/components/admin/SubmissionsHistoryTab.svelte';
	import {
		deleteSubmission,
		formatSubmissionDate,
		listSubmissionsPage,
		updateSubmissionNote,
		updateSubmissionStatus
	} from '#lib/services/submissions';
	import { NoteDrafts } from '#lib/services/noteDrafts.svelte';
	import { warnOnUnsaved } from '#lib/utils/unsavedGuard';
	import {
		buildSubmissionsUrlQuery,
		parseSubmissionsUrlState,
		type HistoryUrlState,
		type SubmissionsQueueFilter,
		type SubmissionsViewTab
	} from '#lib/services/submissionsUrlState';
	import { canManageSubmissions } from '#lib/services/userProfile';
	import type { GraduateSubmission, SubmissionStatus } from '#lib/schemas/submissions';

	const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';

	const canManage = $derived(canManageSubmissions(authService.profile, PROJECT_ID));

	let items = $state<GraduateSubmission[]>([]);
	let loading = $state(true);
	let loadingMore = $state(false);
	let hasMore = $state(false);
	let nextCursor = $state<unknown | null>(null);
	let errorMsg = $state('');
	const initialUrl = parseSubmissionsUrlState(
		typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : page.url.searchParams
	);

	let viewTab = $state<SubmissionsViewTab>(initialUrl.tab);
	let filter = $state<SubmissionsQueueFilter>(initialUrl.filter);
	let historyState = $state<HistoryUrlState>(initialUrl.history);
	let selectedId = $state<string | null>(initialUrl.selectedId);
	const notes = new NoteDrafts();
	warnOnUnsaved(() => notes.pending, () => $t('admin.editor.leaveConfirm'));
	let copiedMsg = $state('');
	let busyId = $state<string | null>(null);
	let search = $state('');

	function syncPageUrl() {
		if (typeof window === 'undefined') return;
		const qs = buildSubmissionsUrlQuery({
			tab: viewTab,
			filter,
			selectedId,
			history: historyState
		});
		const target = qs ? `${resolve('/admin/submissions')}?${qs}` : resolve('/admin/submissions');
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- базовий шлях додано через resolve(), query зібрано через buildSubmissionsUrlQuery
		goto(target, { state: {}, shallow: true, replace: true });
	}

	function handleHistoryStateChange(next: HistoryUrlState) {
		historyState = next;
		syncPageUrl();
	}

	$effect(() => {
		if (!authService.loading && !authService.isAuthenticated) {
			goto(resolve('/admin/login'));
		}
	});

	async function load() {
		loading = true;
		errorMsg = '';
		try {
			const page = await listSubmissionsPage({ pageSize: 100 });
			items = page.items;
			nextCursor = page.nextCursor;
			hasMore = page.hasMore;
			const nextList = items.filter((item) => matchesFilter(item, filter));
			const current = nextList.find((i) => i.id === selectedId) ?? nextList[0] ?? null;
			selectedId = current?.id ?? null;
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : $t('admin.submissions.errLoad');
		} finally {
			loading = false;
		}
	}

	async function loadMore() {
		if (!hasMore || !nextCursor || loadingMore) return;
		loadingMore = true;
		errorMsg = '';
		try {
			const page = await listSubmissionsPage({ pageSize: 100, cursor: nextCursor });
			const seen = new Set(items.map((i) => i.id));
			items = [...items, ...page.items.filter((i) => !seen.has(i.id))];
			nextCursor = page.nextCursor;
			hasMore = page.hasMore;
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : $t('admin.submissions.errLoadMore');
		} finally {
			loadingMore = false;
		}
	}

	$effect(() => {
		if (!authService.loading && authService.isAuthenticated && canManage) {
			load();
		}
	});

	function matchesFilter(item: GraduateSubmission, f: typeof filter): boolean {
		if (f === 'graduate' || f === 'student') return item.variant === f;
		if (f === 'new' || f === 'approved' || f === 'rejected') return item.status === f;
		return true;
	}

	const filtered = $derived(
		items.filter(
			(item) =>
				matchesFilter(item, filter) &&
				`${item.name} ${item.nickname ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())
		)
	);
	const selected = $derived(filtered.find((i) => i.id === selectedId) ?? filtered[0] ?? null);

	$effect(() => {
		// Поки перелік порожній, лишається заявка з адреси: її ще не завантажено.
		if (selected) selectedId = selected.id ?? null;
	});

	function setViewTab(next: SubmissionsViewTab) {
		if (viewTab === next) return;
		viewTab = next;
		syncPageUrl();
	}

	function setFilter(next: SubmissionsQueueFilter) {
		if (filter === next) return;
		filter = next;
		syncPageUrl();
	}

	function selectItem(item: GraduateSubmission) {
		selectedId = item.id ?? null;
		syncPageUrl();
		// На вузькому екрані анкета лежить під списком — інакше дотик нібито нічого не робить.
		if (window.matchMedia('(max-width: 820px)').matches) {
			void tick().then(() => document.querySelector('.subs-detail')?.scrollIntoView({ block: 'start' }));
		}
	}

	function openFromHistory(id: string) {
		const item = items.find((i) => i.id === id);
		if (!item) return;
		viewTab = 'queue';
		filter = 'all';
		search = '';
		selectItem(item);
	}

	/** Нотатка разом зі статусом; без `status` — сама нотатка. */
	async function moderate(item: GraduateSubmission, status?: SubmissionStatus) {
		if (!item.id) return;
		busyId = item.id;
		const moderatorNote = notes.textFor(item).trim();
		try {
			if (status) await updateSubmissionStatus(item.id, status, moderatorNote);
			else await updateSubmissionNote(item.id, moderatorNote);
			notes.saved(item.id, moderatorNote);
			items = items.map((x) => (x.id === item.id ? { ...x, status: status ?? x.status, moderatorNote } : x));
			toast.success(
				status
					? $t('admin.submissions.statusSaved', { values: { name: item.name, status: STATUS_LABELS[status] } })
					: $t('admin.submissions.noteSaved')
			);
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : $t(status ? 'admin.submissions.errStatus' : 'admin.submissions.errNote');
			toast.error(errorMsg);
		} finally {
			busyId = null;
		}
	}

	async function remove(item: GraduateSubmission) {
		if (!item.id) return;
		if (!(await toast.confirm($t('admin.submissions.confirmDelete', { values: { name: item.name } })))) return;
		busyId = item.id;
		try {
			await deleteSubmission(item.id);
			notes.forget(item.id);
			items = items.filter((x) => x.id !== item.id);
			const nextList = items.filter((x) => matchesFilter(x, filter));
			if (selectedId === item.id) {
				selectedId = nextList[0]?.id ?? null;
			}
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : $t('admin.submissions.errDelete');
		} finally {
			busyId = null;
		}
	}

	async function copyText(text: string, label: string) {
		try {
			await navigator.clipboard.writeText(text);
			copiedMsg = label;
			toast.success(label);
			setTimeout(() => {
				if (copiedMsg === label) copiedMsg = '';
			}, 2500);
		} catch {
			errorMsg = $t('admin.submissions.errCopy');
		}
	}

	const STATUS_LABELS: Record<SubmissionStatus, string> = $derived({
		new: $t('admin.submissions.statusNew'),
		approved: $t('admin.submissions.statusApproved'),
		rejected: $t('admin.submissions.statusRejected')
	});
</script>

<section class="subs-page admin-page container" data-testid="admin-submissions-section">
	<div class="subs-header">
		<h1>{$t('admin.submissions.title')}</h1>
		<button type="button" class="btn btn-outline" onclick={load} disabled={loading}>
			<RefreshCw size={16} aria-hidden="true" />
			<span>{$t('admin.submissions.refresh')}</span>
		</button>
	</div>

	{#if authService.loading}
		<p>{$t('admin.submissions.checkingAccess')}</p>
	{:else if !canManage}
		<p class="subs-error">{$t('admin.submissions.noPermission')}</p>
	{:else}
		<div class="subs-tabs" role="tablist" aria-label={$t('admin.submissions.viewModeAria')}>
			<button type="button" role="tab" aria-selected={viewTab === 'queue'} class="filter-pill" class:is-active={viewTab === 'queue'} onclick={() => setViewTab('queue')} data-testid="admin-subs-queue-tab-btn">
				{$t('admin.submissions.tabQueue')}
			</button>
			<button type="button" role="tab" aria-selected={viewTab === 'history'} class="filter-pill" class:is-active={viewTab === 'history'} onclick={() => setViewTab('history')} data-testid="admin-subs-history-tab-btn">
				{$t('admin.submissions.tabHistory')}
			</button>
		</div>

		{#if viewTab === 'history'}
			<SubmissionsHistoryTab
				liveSubmissions={items}
				hasMoreLive={hasMore}
				loadingMoreLive={loadingMore}
				initialState={historyState}
				onStateChange={handleHistoryStateChange}
				onLoadMoreLive={loadMore}
				onCopy={copyText}
				onOpen={openFromHistory}
			/>
		{:else}
			<div class="subs-filters" role="group" aria-label={$t('admin.submissions.filterAria')}>
			{#each [
				['all', $t('admin.submissions.filterAll')],
				['new', $t('admin.submissions.filterNew')],
				['graduate', $t('admin.submissions.filterGraduate')],
				['student', $t('admin.submissions.filterStudent')],
				['approved', $t('admin.submissions.filterApproved')],
				['rejected', $t('admin.submissions.filterRejected')]
			] as const as [key, label] (key)}
				{@const count = items.filter((item) => matchesFilter(item, key)).length}
				<button
					type="button"
					aria-pressed={filter === key}
					class="filter-pill"
					class:is-active={filter === key}
					onclick={() => setFilter(key)}
				>
					<span>{label}</span>
					<span class="filter-pill__count">{count}</span>
				</button>
			{/each}
		</div>

		<input type="search" class="subs-search" bind:value={search} placeholder={$t('admin.submissions.search')} aria-label={$t('admin.submissions.search')} data-testid="admin-subs-search-input" />

		{#if errorMsg}
			<div class="subs-error" role="alert">{errorMsg}</div>
		{/if}

		{#if loading}
			<div class="subs-loading">
				<Loader2 size={24} class="spinner" aria-hidden="true" />
				<span>{$t('admin.submissions.loading')}</span>
			</div>
		{:else if filtered.length === 0}
			<p class="subs-empty">{$t('admin.submissions.empty')}</p>
		{:else}
			<div class="subs-layout">
				<aside class="subs-list" aria-label={$t('admin.submissions.listAria')}>
					{#each filtered as item (item.id)}
						<button
							type="button"
							class="subs-item"
							class:is-selected={selected?.id === item.id}
							onclick={() => selectItem(item)}
						>
							<SubmissionAvatar {item} />
							<div class="subs-item__body">
							<div class="subs-item__top">
								<strong>{item.name}</strong>
								<span class="badge badge--{item.status}">{STATUS_LABELS[item.status]}</span>
							</div>
							<div class="subs-item__meta">
								<span>{item.variant === 'student' ? $t('admin.submissions.planetLabel') : $t('admin.submissions.gradYearTag', { values: { year: item.graduationYear ?? '—' } })}</span>
								{#if item.nickname}
									<span>/{item.nickname}</span>
								{/if}
								{#if formatSubmissionDate(item.createdAt)}
									<span>{formatSubmissionDate(item.createdAt)}</span>
								{/if}
								{#if notes.has(item)}
									<span>{$t('admin.submissions.noteUnsaved')}</span>
								{/if}
							</div>
							</div>
						</button>
					{/each}
					{#if hasMore}
						<button
							type="button"
							class="btn btn-outline btn-sm"
							disabled={loadingMore}
							onclick={loadMore}
						>
							{loadingMore ? $t('admin.submissions.loadingShort') : $t('admin.submissions.loadMore')}
						</button>
					{/if}
				</aside>

				{#if selected}
					<SubmissionDetail
						{selected}
						noteDraft={notes.textFor(selected)}
						noteUnsaved={notes.has(selected)}
						{busyId}
						{copiedMsg}
						onNoteChange={(val) => notes.edit(selected, val)}
						onSaveNote={(item) => moderate(item)}
						onSetStatus={moderate}
						onRemove={remove}
						onCopy={copyText}
					/>
				{/if}
			</div>
		{/if}
		{/if}
	{/if}
</section>

<style>
	.subs-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem; }
	.subs-header h1 { margin: 0; }
	.subs-search { width: min(100%, 340px); margin-bottom: 1rem; padding: 0.55rem 0.85rem; border-radius: 0.75rem; border: var(--hairline-width) solid var(--border-main); background: var(--bg-card); color: var(--text-main); font: inherit; }
	.subs-tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; flex-wrap: wrap; }
	.subs-filters { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.5rem; }
	.filter-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		padding: 0.38rem 0.55rem 0.38rem 0.9rem;
		border-radius: 9999px;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card);
		color: var(--text-main);
		cursor: pointer;
		font-weight: 500;
		transition: border-color 0.15s ease, background-color 0.15s ease;
	}
	.filter-pill:hover {
		border-color: var(--accent-primary);
	}
	.filter-pill__count {
		display: inline-grid;
		place-items: center;
		min-width: 1.45rem;
		height: 1.45rem;
		padding: 0 0.42rem;
		border-radius: 9999px;
		font-size: 0.78rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		background: color-mix(in srgb, var(--accent-primary) 16%, var(--bg-page));
		color: var(--accent-text);
		border: var(--hairline-width) solid color-mix(in srgb, var(--accent-primary) 32%, var(--border-main));
	}
	.filter-pill.is-active {
		background: var(--accent-primary);
		color: var(--text-on-accent);
		border-color: var(--accent-primary);
	}
	.filter-pill.is-active .filter-pill__count {
		background: color-mix(in srgb, var(--text-on-accent) 18%, transparent);
		color: var(--text-on-accent);
		border-color: color-mix(in srgb, var(--text-on-accent) 28%, transparent);
	}
	.subs-layout {
		display: grid;
		grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
		gap: 1.25rem;
		align-items: start;
	}
	@media (max-width: 820px) {
		.subs-layout {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.subs-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.subs-item {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		text-align: left;
		padding: 0.85rem 1rem;
		border-radius: 1rem;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card);
		color: var(--text-main);
		cursor: pointer;
	}
	.subs-item__body {
		flex: 1;
		min-width: 0;
	}
	.subs-item.is-selected {
		border-color: var(--accent-primary);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 25%, transparent);
	}
	.subs-item__top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.25rem;
	}
	.subs-item__meta {
		font-size: 0.85rem;
		opacity: 0.75;
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.badge {
		font-size: 0.75rem;
		padding: 0.15rem 0.5rem;
		border-radius: 9999px;
		font-weight: 600;
	}
	.badge--new {
		background: color-mix(in srgb, var(--accent-primary) 20%, transparent);
	}
	.badge--approved {
		background: rgb(34 197 94 / 0.18);
	}
	.badge--rejected {
		background: rgb(239 68 68 / 0.18);
	}
	.subs-error {
		color: #ef4444;
		margin-bottom: 1rem;
	}
	.subs-loading {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 2rem 0;
	}
</style>
