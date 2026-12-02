<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { ArrowUpDown, Copy, ExternalLink } from '@lucide/svelte';
	import type { GraduateSubmission } from '#lib/schemas/submissions';
	import {
		HISTORY_PERIOD_PRESETS,
		defaultCustomRange,
		fetchStaticSubmissionsHistory,
		filterAndSortHistory,
		formatDisplayDateTime,
		formatHistoryReportText,
		mergeSubmissionsHistory,
		resolvePeriodRange,
		type HistoryItem,
		type PeriodPreset
	} from '#lib/services/submissionsHistory';

	interface Props {
		liveSubmissions: GraduateSubmission[];
		hasMoreLive: boolean;
		loadingMoreLive: boolean;
		onLoadMoreLive: () => Promise<void>;
		onCopy: (text: string, label: string) => void;
	}

	let { liveSubmissions, hasMoreLive, loadingMoreLive, onLoadMoreLive, onCopy }: Props = $props();

	let staticItems = $state<HistoryItem[]>([]);
	let loading = $state(true);
	let loadError = $state('');

	let preset = $state<PeriodPreset>('30d');
	const initialRange = defaultCustomRange(30);
	let customFrom = $state(initialRange.from);
	let customTo = $state(initialRange.to);

	let variant = $state<'all' | 'graduate' | 'student'>('all');
	let order = $state<'desc' | 'asc'>('desc');
	let uniquePeople = $state(false);
	let includeRejected = $state(false);

	onMount(async () => {
		try {
			staticItems = await fetchStaticSubmissionsHistory();
		} catch (e) {
			loadError = e instanceof Error ? e.message : 'Не вдалося завантажити історію анкет.';
		} finally {
			loading = false;
		}
	});

	const merged = $derived(mergeSubmissionsHistory(staticItems, liveSubmissions, includeRejected));
	const range = $derived(resolvePeriodRange(preset, customFrom, customTo));
	const rows = $derived(
		filterAndSortHistory(merged, {
			from: range.from,
			to: range.to,
			variant,
			order,
			uniquePeople
		})
	);

	const uniqueCount = $derived(
		new Set(rows.map((r) => r.graduateId || r.name.toLowerCase().trim())).size
	);
	const gradsCount = $derived(rows.filter((r) => r.variant === 'graduate').length);
	const studentsCount = $derived(rows.filter((r) => r.variant === 'student').length);
</script>

<div class="hist-wrap" data-testid="admin-submissions-history-section">
	{#if loadError}
		<p class="hist-error" role="alert">{loadError}</p>
	{/if}

	<div class="hist-controls">
		<div class="hist-pills" role="group" aria-label="Період звіту">
			{#each HISTORY_PERIOD_PRESETS as p (p.id)}
				<button
					type="button"
					class="hist-pill"
					class:is-active={preset === p.id}
					onclick={() => (preset = p.id)}
					data-testid="hist-preset-{p.id}-btn"
				>
					{p.label}
				</button>
			{/each}
		</div>

		{#if preset === 'custom'}
			<div class="hist-dates">
				<label>Від <input type="date" bind:value={customFrom} data-testid="hist-from-input" /></label>
				<label>До <input type="date" bind:value={customTo} data-testid="hist-to-input" /></label>
			</div>
		{/if}

		<div class="hist-bar">
			<div class="hist-pills" role="group" aria-label="Тип анкети">
				{#each [['all', 'Усі'], ['graduate', 'Випускники'], ['student', 'Учні (Планета)']] as const as [key, label] (key)}
					<button
						type="button"
						class="hist-pill"
						class:is-active={variant === key}
						onclick={() => (variant = key)}
					>
						{label}
					</button>
				{/each}
			</div>

			<div class="hist-toggles">
				<label class="hist-check">
					<input type="checkbox" bind:checked={uniquePeople} />
					<span>Без дублів (1 на людину)</span>
				</label>
				<label class="hist-check">
					<input type="checkbox" bind:checked={includeRejected} />
					<span>Показувати відхилені</span>
				</label>
				<button
					type="button"
					class="btn btn-outline btn-sm"
					onclick={() => (order = order === 'desc' ? 'asc' : 'desc')}
					data-testid="hist-sort-btn"
				>
					<ArrowUpDown size={14} aria-hidden="true" />
					<span>{order === 'desc' ? 'Спочатку нові' : 'Спочатку старі'}</span>
				</button>
				{#if hasMoreLive}
					<button
						type="button"
						class="btn btn-outline btn-sm"
						disabled={loadingMoreLive}
						onclick={onLoadMoreLive}
					>
						{loadingMoreLive ? 'Довантаження…' : 'Довантажити з Firestore'}
					</button>
				{/if}
			</div>
		</div>
	</div>

	<div class="hist-summary">
		<div class="hist-summary__head">
			<div>
				<h2>Хронологія заповнення анкет</h2>
				<p class="hist-summary__period">{range.label}</p>
			</div>
			<button
				type="button"
				class="btn btn-primary btn-sm"
				disabled={rows.length === 0}
				onclick={() => onCopy(formatHistoryReportText(rows, range.label), 'Звіт скопійовано')}
				data-testid="hist-copy-report-btn"
			>
				<Copy size={15} aria-hidden="true" />
				<span>Скопіювати звіт текстом</span>
			</button>
		</div>

		<div class="hist-stats">
			<div class="hist-stat">
				<strong>{rows.length}</strong>
				<span>Заповнень</span>
			</div>
			<div class="hist-stat">
				<strong>{uniqueCount}</strong>
				<span>Унікальних людей</span>
			</div>
			<div class="hist-stat">
				<strong>{gradsCount}</strong>
				<span>Випускників</span>
			</div>
			<div class="hist-stat">
				<strong>{studentsCount}</strong>
				<span>Учнів (Планета)</span>
			</div>
		</div>

		{#if loading}
			<p class="hist-note">Завантаження архіву…</p>
		{:else if rows.length === 0}
			<p class="hist-note">За обраний період анкет немає.</p>
		{:else}
			<div class="hist-table-wrap">
				<table class="hist-table" data-testid="hist-results-list">
					<thead>
						<tr>
							<th>#</th>
							<th>Дата і час</th>
							<th>Ім’я Прізвище</th>
							<th>Роль / випуск</th>
							<th>Джерело</th>
						</tr>
					</thead>
					<tbody>
						{#each rows as row, i (row.key)}
							<tr>
								<td class="hist-num">{i + 1}</td>
								<td class="hist-date">{formatDisplayDateTime(row.submittedAt)}</td>
								<td>
									{#if row.slug}
										<a
											href={resolve('/projects/galaxy-graduates/[address]', { address: row.slug })}
											target="_blank"
											rel="noopener"
											class="hist-link"
										>
											<span>{row.name}</span>
											<ExternalLink size={12} aria-hidden="true" />
										</a>
									{:else}
										{row.name}
									{/if}
								</td>
								<td>{row.variant === 'student' ? 'Планета Творчості' : `Випуск ${row.graduationYear ?? '—'}`}</td>
								<td>
									<span class="hist-src" class:is-site={row.source === 'site'}>
										{row.source === 'site' ? 'Сайт' : 'Google Forms'}
									</span>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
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
	.hist-toggles { display: flex; align-items: center; gap: 0.85rem; flex-wrap: wrap; }
	.hist-check { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.86rem; cursor: pointer; }
	.hist-summary { background: var(--bg-card); border: var(--hairline-width) solid var(--border-main); border-radius: 1rem; padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; }
	.hist-summary__head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
	.hist-summary__head h2 { margin: 0; font-size: 1.2rem; }
	.hist-summary__period { margin: 0.2rem 0 0; font-size: 0.9rem; color: var(--color-muted-text); }
	.hist-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(130px, 100%), 1fr)); gap: 0.75rem; }
	.hist-stat { padding: 0.75rem 0.9rem; border-radius: 0.75rem; border: var(--hairline-width) solid var(--border-main); background: var(--bg-page); display: flex; flex-direction: column; gap: 0.15rem; }
	.hist-stat strong { font-size: 1.45rem; line-height: 1.1; font-variant-numeric: tabular-nums; }
	.hist-stat span { font-size: 0.8rem; color: var(--color-muted-text); }
	.hist-table-wrap { overflow-x: auto; }
	.hist-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
	.hist-table th, .hist-table td {
		padding: 0.5rem 0.65rem;
		border-bottom: var(--hairline-width) solid var(--border-main);
		text-align: left;
	}
	.hist-table th { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-muted-text); }
	.hist-num, .hist-date { font-variant-numeric: tabular-nums; white-space: nowrap; }
	.hist-link { display: inline-flex; align-items: center; gap: 0.3rem; color: var(--accent-text); text-decoration: none; }
	.hist-link:hover { text-decoration: underline; }
	.hist-src {
		font-size: 0.76rem;
		padding: 0.14rem 0.5rem;
		border-radius: 999px;
		border: var(--hairline-width) solid var(--border-main);
		color: var(--color-muted-text);
	}
	.hist-src.is-site {
		background: color-mix(in srgb, var(--accent-primary) 14%, transparent);
		border-color: color-mix(in srgb, var(--accent-primary) 40%, var(--border-main));
		color: var(--accent-text);
	}
	.hist-note { margin: 0; color: var(--color-muted-text); }
</style>
