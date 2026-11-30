<script lang="ts">
	import { authService } from '$lib/controllers/auth.svelte';
	import { toast } from '$lib/controllers/toast.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ArrowLeft, Loader2, RefreshCw } from 'lucide-svelte';
	import SubmissionDetail from '$lib/components/admin/SubmissionDetail.svelte';
	import {
		deleteSubmission,
		formatSubmissionDate,
		listSubmissions,
		updateSubmissionStatus
	} from '$lib/services/submissions';
	import type { GraduateSubmission, SubmissionStatus } from '$lib/schemas/submissions';

	const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';

	const permissions = $derived(authService.profile?.projects?.[PROJECT_ID]?.permissions);
	const isSuperAdmin = $derived(authService.profile?.isSuperAdmin === true);
	const canManage = $derived(
		isSuperAdmin ||
			authService.profile?.projects?.[PROJECT_ID]?.role === 'admin' ||
			permissions?.canEditArticles ||
			permissions?.canEditPages
	);

	let items = $state<GraduateSubmission[]>([]);
	let loading = $state(true);
	let errorMsg = $state('');
	let filter = $state<'all' | 'graduate' | 'student' | 'new' | 'approved' | 'rejected'>('all');
	let selectedId = $state<string | null>(null);
	let noteDraft = $state('');
	let copiedMsg = $state('');
	let busyId = $state<string | null>(null);

	$effect(() => {
		if (!authService.loading && !authService.isAuthenticated) {
			goto(resolve('/admin/login'));
		}
	});

	async function load() {
		loading = true;
		errorMsg = '';
		try {
			items = await listSubmissions();
			const current = items.find((i) => i.id === selectedId) ?? items[0] ?? null;
			selectedId = current?.id ?? null;
			noteDraft = current?.moderatorNote ?? '';
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося завантажити заявки.';
		} finally {
			loading = false;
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

	const filtered = $derived(items.filter((item) => matchesFilter(item, filter)));
	const selected = $derived(filtered.find((i) => i.id === selectedId) ?? filtered[0] ?? null);

	function setFilter(next: typeof filter) {
		filter = next;
		const nextList = items.filter((item) => matchesFilter(item, next));
		const nextSelected = nextList.find((i) => i.id === selectedId) ?? nextList[0] ?? null;
		selectedId = nextSelected?.id ?? null;
		noteDraft = nextSelected?.moderatorNote ?? '';
	}

	function selectItem(item: GraduateSubmission) {
		selectedId = item.id ?? null;
		noteDraft = item.moderatorNote ?? '';
	}

	async function setStatus(item: GraduateSubmission, status: SubmissionStatus) {
		if (!item.id) return;
		busyId = item.id;
		const trimmedNote = noteDraft.trim();
		try {
			await updateSubmissionStatus(item.id, status, trimmedNote);
			noteDraft = trimmedNote;
			items = items.map((x) =>
				x.id === item.id ? { ...x, status, moderatorNote: trimmedNote } : x
			);
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Помилка оновлення статусу.';
		} finally {
			busyId = null;
		}
	}

	async function remove(item: GraduateSubmission) {
		if (!item.id) return;
		if (!(await toast.confirm(`Видалити заявку «${item.name}»?`))) return;
		busyId = item.id;
		try {
			await deleteSubmission(item.id);
			items = items.filter((x) => x.id !== item.id);
			const nextList = items.filter((x) => matchesFilter(x, filter));
			if (selectedId === item.id) {
				selectedId = nextList[0]?.id ?? null;
				noteDraft = nextList[0]?.moderatorNote ?? '';
			}
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Помилка видалення.';
		} finally {
			busyId = null;
		}
	}

	async function copyText(text: string, label: string) {
		try {
			await navigator.clipboard.writeText(text);
			copiedMsg = label;
			setTimeout(() => {
				if (copiedMsg === label) copiedMsg = '';
			}, 2500);
		} catch {
			errorMsg = 'Не вдалося скопіювати в буфер обміну.';
		}
	}

	const STATUS_LABELS: Record<SubmissionStatus, string> = {
		new: 'Нова',
		approved: 'Оброблено',
		rejected: 'Відхилено'
	};
</script>

<section class="subs-page container" data-testid="admin-submissions-section">
	<div class="subs-header">
		<div class="subs-header__left">
			<a href={resolve('/admin')} class="btn btn-outline btn-sm">
				<ArrowLeft size={16} aria-hidden="true" />
				<span>Назад в адмінку</span>
			</a>
			<h1>Анкети випускників та учнів</h1>
		</div>
		<button type="button" class="btn btn-outline" onclick={load} disabled={loading}>
			<RefreshCw size={16} aria-hidden="true" />
			<span>Оновити</span>
		</button>
	</div>

	{#if authService.loading}
		<p>Перевірка доступу…</p>
	{:else if !canManage}
		<p class="subs-error">У вас немає прав для перегляду заявок.</p>
	{:else}
		<div class="subs-filters" role="tablist" aria-label="Фільтр заявок">
			{#each [
				['all', `Усі (${items.length})`],
				['new', `Нові (${items.filter((i) => i.status === 'new').length})`],
				['graduate', 'Випускники'],
				['student', 'Учні (Планета)'],
				['approved', 'Оброблені'],
				['rejected', 'Відхилені']
			] as [key, label] (key)}
				<button
					type="button"
					class="filter-pill"
					class:is-active={filter === key}
					onclick={() => setFilter(key as typeof filter)}
				>
					{label}
				</button>
			{/each}
		</div>

		{#if errorMsg}
			<div class="subs-error" role="alert">{errorMsg}</div>
		{/if}

		{#if loading}
			<div class="subs-loading">
				<Loader2 size={24} class="spinner" aria-hidden="true" />
				<span>Завантаження заявок…</span>
			</div>
		{:else if filtered.length === 0}
			<p class="subs-empty">Заявок за цим фільтром поки немає.</p>
		{:else}
			<div class="subs-layout">
				<aside class="subs-list" aria-label="Список анкет">
					{#each filtered as item (item.id)}
						<button
							type="button"
							class="subs-item"
							class:is-selected={selected?.id === item.id}
							onclick={() => selectItem(item)}
						>
							<div class="subs-item__top">
								<strong>{item.name}</strong>
								<span class="badge badge--{item.status}">{STATUS_LABELS[item.status]}</span>
							</div>
							<div class="subs-item__meta">
								<span>{item.variant === 'student' ? 'Планета Творчості' : `Випуск ${item.graduationYear ?? '—'}`}</span>
								{#if item.nickname}
									<span>/{item.nickname}</span>
								{/if}
								{#if formatSubmissionDate(item.createdAt)}
									<span>{formatSubmissionDate(item.createdAt)}</span>
								{/if}
							</div>
						</button>
					{/each}
				</aside>

				{#if selected}
					<SubmissionDetail
						{selected}
						{noteDraft}
						{busyId}
						{copiedMsg}
						onNoteChange={(val) => (noteDraft = val)}
						onSetStatus={setStatus}
						onRemove={remove}
						onCopy={copyText}
					/>
				{/if}
			</div>
		{/if}
	{/if}
</section>

<style>
	.subs-page {
		padding: 2rem 1rem 4rem;
	}
	.subs-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
		margin-bottom: 1.5rem;
	}
	.subs-header__left {
		display: flex;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
	}
	.subs-header h1 {
		margin: 0;
		font-size: 1.6rem;
	}
	.subs-filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 1.5rem;
	}
	.filter-pill {
		padding: 0.45rem 0.9rem;
		border-radius: 9999px;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card);
		color: var(--text-main);
		cursor: pointer;
		font-weight: 500;
	}
	.filter-pill.is-active {
		background: var(--accent-primary);
		color: var(--text-on-accent);
		border-color: var(--accent-primary);
	}
	.subs-layout {
		display: grid;
		grid-template-columns: minmax(260px, 340px) 1fr;
		gap: 1.25rem;
		align-items: start;
	}
	@media (max-width: 820px) {
		.subs-layout {
			grid-template-columns: 1fr;
		}
	}
	.subs-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.subs-item {
		text-align: left;
		padding: 0.85rem 1rem;
		border-radius: 1rem;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card);
		color: var(--text-main);
		cursor: pointer;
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
