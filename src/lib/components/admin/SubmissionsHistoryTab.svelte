<script lang="ts">
	import { t } from 'svelte-i18n';
	import { onMount, untrack } from 'svelte';
	import { ArrowUpDown, Copy } from '@lucide/svelte';
	import SubmissionsHistoryTable from './SubmissionsHistoryTable.svelte';
	import type { GraduateSubmission } from '#lib/schemas/submissions';
	import {
		HISTORY_PERIOD_PRESETS,
		defaultCustomRange,
		fetchStaticSubmissionsHistory,
		filterAndSortHistory,
		formatHistoryReportText,
		mergeSubmissionsHistory,
		resolvePeriodRange,
		type HistoryItem,
		type PeriodPreset
	} from '#lib/services/submissionsHistory';
	import {
		enrichHistoryRows,
		summarizeEnrichedMasters
	} from '#lib/services/submissionsHistoryAvatars';
	import type { HistoryUrlState } from '#lib/services/submissionsUrlState';

	const PERIOD_KEYS: Record<PeriodPreset, string> = {
		'30d': 'admin.submissions.histPeriod30d',
		thisMonth: 'admin.submissions.histPeriodThisMonth',
		prevMonth: 'admin.submissions.histPeriodPrevMonth',
		'7d': 'admin.submissions.histPeriod7d',
		all: 'admin.submissions.histPeriodAll',
		custom: 'admin.submissions.histPeriodCustom'
	};

	interface Props {
		liveSubmissions: GraduateSubmission[];
		hasMoreLive: boolean;
		loadingMoreLive: boolean;
		initialState?: HistoryUrlState;
		onStateChange?: (next: HistoryUrlState) => void;
		onLoadMoreLive: () => Promise<void>;
		onCopy: (text: string, label: string) => void;
		onOpen: (submissionId: string) => void;
	}

	let {
		liveSubmissions,
		hasMoreLive,
		loadingMoreLive,
		initialState,
		onStateChange,
		onLoadMoreLive,
		onCopy,
		onOpen
	}: Props = $props();

	let staticItems = $state<HistoryItem[]>([]);
	let loading = $state(true);
	let loadError = $state('');

	const initialRange = defaultCustomRange(30);
	const init = untrack(() => initialState);
	let preset = $state<PeriodPreset>(init?.preset ?? '30d');
	let customFrom = $state(init?.customFrom ?? initialRange.from);
	let customTo = $state(init?.customTo ?? initialRange.to);

	let variant = $state<'all' | 'graduate' | 'student'>(init?.variant ?? 'all');
	let order = $state<'desc' | 'asc'>(init?.order ?? 'desc');
	let uniquePeople = $state(init?.uniquePeople ?? false);
	let includeRejected = $state(init?.includeRejected ?? false);
	let selectedMasterId = $state<string | null>(init?.master ?? null);

	function emitState() {
		onStateChange?.({
			preset,
			customFrom,
			customTo,
			variant,
			order,
			uniquePeople,
			includeRejected,
			master: selectedMasterId
		});
	}

	onMount(async () => {
		try {
			staticItems = await fetchStaticSubmissionsHistory();
		} catch (e) {
			loadError = e instanceof Error ? e.message : $t('admin.submissions.histErrLoad');
		} finally {
			loading = false;
		}
	});

	const merged = $derived(mergeSubmissionsHistory(staticItems, liveSubmissions, includeRejected));
	const range = $derived(resolvePeriodRange(preset, customFrom, customTo));
	const baseRows = $derived(
		filterAndSortHistory(merged, {
			from: range.from,
			to: range.to,
			variant,
			order,
			uniquePeople
		})
	);
	const enrichedBase = $derived(enrichHistoryRows(baseRows));
	const masterStats = $derived(summarizeEnrichedMasters(enrichedBase));
	const enrichedRows = $derived(
		selectedMasterId
			? enrichedBase.filter((item) => item.masters.some((m) => m.id === selectedMasterId))
			: enrichedBase
	);

	const uniqueCount = $derived(
		new Set(enrichedRows.map((r) => r.row.graduateId || r.row.name.toLowerCase().trim())).size
	);
	const gradsCount = $derived(enrichedRows.filter((r) => r.row.variant === 'graduate').length);
	const studentsCount = $derived(enrichedRows.filter((r) => r.row.variant === 'student').length);
</script>

<div class="hist-wrap" data-testid="admin-submissions-history-section">
	{#if loadError}
		<p class="hist-error" role="alert">{loadError}</p>
	{/if}

	<div class="hist-controls">
		<div class="hist-pills" role="group" aria-label={$t('admin.submissions.histPeriodAria')}>
			{#each HISTORY_PERIOD_PRESETS as p (p.id)}
				<button
					type="button"
					class="hist-pill"
					class:is-active={preset === p.id}
					aria-pressed={preset === p.id}
					onclick={() => {
						preset = p.id;
						emitState();
					}}
					data-testid="hist-preset-{p.id}-btn"
				>
					{$t(PERIOD_KEYS[p.id])}
				</button>
			{/each}
		</div>

		{#if preset === 'custom'}
			<div class="hist-dates">
				<label>{$t('admin.submissions.histFrom')} <input type="date" bind:value={customFrom} onchange={emitState} data-testid="hist-from-input" /></label>
				<label>{$t('admin.submissions.histTo')} <input type="date" bind:value={customTo} onchange={emitState} data-testid="hist-to-input" /></label>
			</div>
		{/if}

		<div class="hist-bar">
			<div class="hist-pills" role="group" aria-label={$t('admin.submissions.histVariantAria')}>
				{#each [['all', $t('admin.submissions.histVarAll')], ['graduate', $t('admin.submissions.histVarGraduate')], ['student', $t('admin.submissions.histVarStudent')]] as const as [key, label] (key)}
					<button
						type="button"
						class="hist-pill"
						class:is-active={variant === key}
						aria-pressed={variant === key}
						onclick={() => {
							variant = key;
							emitState();
						}}
					>
						{label}
					</button>
				{/each}
			</div>

			<div class="hist-toggles">
				<label class="switch-label hist-switch" data-testid="hist-unique-label">
					<input type="checkbox" class="switch-input" bind:checked={uniquePeople} onchange={emitState} />
					<span class="switch-slider"></span>
					<span class="switch-text">{$t('admin.submissions.histUniquePeople')}</span>
				</label>
				<label class="switch-label hist-switch" data-testid="hist-rejected-label">
					<input type="checkbox" class="switch-input" bind:checked={includeRejected} onchange={emitState} />
					<span class="switch-slider"></span>
					<span class="switch-text">{$t('admin.submissions.histShowRejected')}</span>
				</label>
				<button
					type="button"
					class="btn btn-outline btn-sm"
					onclick={() => {
						order = order === 'desc' ? 'asc' : 'desc';
						emitState();
					}}
					data-testid="hist-sort-btn"
				>
					<ArrowUpDown size={14} aria-hidden="true" />
					<span>{order === 'desc' ? $t('admin.submissions.histOrderDesc') : $t('admin.submissions.histOrderAsc')}</span>
				</button>
				{#if hasMoreLive}
					<button
						type="button"
						class="btn btn-outline btn-sm"
						disabled={loadingMoreLive}
						onclick={onLoadMoreLive}
					>
						{loadingMoreLive ? $t('admin.submissions.histLoadingMore') : $t('admin.submissions.histLoadMoreFirestore')}
					</button>
				{/if}
			</div>
		</div>
	</div>

	<div class="hist-summary">
		<div class="hist-summary__head">
			<div>
				<h2>{$t('admin.submissions.histHeading')}</h2>
				<p class="hist-summary__period">{preset === 'custom' ? range.label : $t(PERIOD_KEYS[preset])}</p>
			</div>
			<button
				type="button"
				class="btn btn-primary btn-sm"
				disabled={enrichedRows.length === 0}
				onclick={() =>
					onCopy(
						formatHistoryReportText(
							enrichedRows.map((e) => e.row),
							range.label
						),
						$t('admin.submissions.histCopySuccess')
					)}
				data-testid="hist-copy-report-btn"
			>
				<Copy size={15} aria-hidden="true" />
				<span>{$t('admin.submissions.histCopyReport')}</span>
			</button>
		</div>

		<div class="hist-stats">
			<div class="hist-stat">
				<strong>{enrichedRows.length}</strong>
				<span>{$t('admin.submissions.histStatTotal')}</span>
			</div>
			<div class="hist-stat">
				<strong>{uniqueCount}</strong>
				<span>{$t('admin.submissions.histStatUnique')}</span>
			</div>
			<div class="hist-stat">
				<strong>{gradsCount}</strong>
				<span>{$t('admin.submissions.histStatGraduates')}</span>
			</div>
			<div class="hist-stat">
				<strong>{studentsCount}</strong>
				<span>{$t('admin.submissions.histStatStudents')}</span>
			</div>
		</div>

		{#if loading}
			<p class="hist-note">{$t('admin.submissions.histLoadingArchive')}</p>
		{:else if enrichedRows.length === 0}
			<p class="hist-note">{$t('admin.submissions.histEmpty')}</p>
		{:else}
			<SubmissionsHistoryTable
				rows={enrichedRows}
				{masterStats}
				{onOpen}
				{selectedMasterId}
				onSelectMaster={(id) => {
					selectedMasterId = id;
					emitState();
				}}
			/>
		{/if}
	</div>
</div>

<style>
	.hist-wrap { display: flex; flex-direction: column; gap: 1rem; }
	.hist-error { color: var(--accent-text); margin: 0; }
	.hist-controls { display: flex; flex-direction: column; gap: 0.75rem; }
	.hist-pills { display: flex; flex-wrap: wrap; gap: 0.45rem; }
	.hist-pill {
		padding: 0.36rem 0.85rem; border-radius: 9999px; border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card); color: var(--text-main); font-size: 0.86rem; font-weight: 500; cursor: pointer;
	}
	.hist-pill.is-active { background: var(--accent-primary); color: var(--text-on-accent); border-color: var(--accent-primary); }
	.hist-dates { display: flex; gap: 0.85rem; flex-wrap: wrap; font-size: 0.9rem; }
	.hist-dates input { margin-left: 0.35rem; padding: 0.3rem 0.55rem; border-radius: 0.5rem; border: var(--hairline-width) solid var(--border-main); background: var(--bg-card); color: var(--text-main); }
	.hist-bar { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
	.hist-toggles { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }
	.hist-switch { gap: 0.55rem; font-size: 0.86rem; }
	.hist-summary { background: var(--bg-card); border: var(--hairline-width) solid var(--border-main); border-radius: 1rem; padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; }
	.hist-summary__head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
	.hist-summary__head h2 { margin: 0; font-size: 1.2rem; }
	.hist-summary__period { margin: 0.2rem 0 0; font-size: 0.9rem; color: var(--color-muted-text); }
	.hist-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(105px, 100%), 1fr)); gap: 0.75rem; }
	.hist-stat { padding: 0.75rem 0.9rem; border-radius: 0.75rem; border: var(--hairline-width) solid var(--border-main); background: var(--bg-page); display: flex; flex-direction: column; gap: 0.15rem; }
	.hist-stat strong { font-size: 1.45rem; line-height: 1.1; font-variant-numeric: tabular-nums; }
	.hist-stat span { font-size: 0.8rem; color: var(--color-muted-text); }
	.hist-note { margin: 0; color: var(--color-muted-text); }
</style>
