<script lang="ts">
	import { t } from 'svelte-i18n';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ArrowUpDown, Copy, ExternalLink } from '@lucide/svelte';
	import { containingBlockOffset } from '#lib/utils/dropdownPlace';
	import {
		resolveCourseMasters,
		resolvePersonAvatar,
		summarizeByMaster,
		initialsOf
	} from '#lib/services/submissionsHistoryAvatars';
	const PERIOD_KEYS: Record<PeriodPreset, string> = {
		'30d': 'admin.submissions.histPeriod30d',
		thisMonth: 'admin.submissions.histPeriodThisMonth',
		prevMonth: 'admin.submissions.histPeriodPrevMonth',
		'7d': 'admin.submissions.histPeriod7d',
		all: 'admin.submissions.histPeriodAll',
		custom: 'admin.submissions.histPeriodCustom'
	};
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
	let selectedMasterId = $state<string | null>(null);
	let tip = $state<{ text: string; x: number; y: number } | null>(null);

	function showTip(event: Event, text: string) {
		const el = event.currentTarget;
		if (!(el instanceof HTMLElement)) return;
		const r = el.getBoundingClientRect();
		const offset = containingBlockOffset(el);
		tip = {
			text,
			x: Math.round(r.left + r.width / 2 - offset.x),
			y: Math.round(r.top - offset.y)
		};
	}

	function hideTip() {
		tip = null;
	}

	const VALID_PRESETS = new Set<PeriodPreset>(HISTORY_PERIOD_PRESETS.map((p) => p.id));

	function syncHistoryUrl() {
		if (typeof window === 'undefined') return;
		const nextUrl = new URL(window.location.href);
		nextUrl.searchParams.set('tab', 'history');
		if (preset !== '30d') nextUrl.searchParams.set('period', preset);
		else nextUrl.searchParams.delete('period');

		if (preset === 'custom' && customFrom) nextUrl.searchParams.set('from', customFrom);
		else nextUrl.searchParams.delete('from');

		if (preset === 'custom' && customTo) nextUrl.searchParams.set('to', customTo);
		else nextUrl.searchParams.delete('to');

		if (variant !== 'all') nextUrl.searchParams.set('variant', variant);
		else nextUrl.searchParams.delete('variant');

		if (order !== 'desc') nextUrl.searchParams.set('order', order);
		else nextUrl.searchParams.delete('order');

		if (uniquePeople) nextUrl.searchParams.set('unique', '1');
		else nextUrl.searchParams.delete('unique');

		if (includeRejected) nextUrl.searchParams.set('rejected', '1');
		else nextUrl.searchParams.delete('rejected');

		if (selectedMasterId) nextUrl.searchParams.set('master', selectedMasterId);
		else nextUrl.searchParams.delete('master');

		// eslint-disable-next-line svelte/no-navigation-without-resolve -- базовий шлях додано через resolve(), search+hash не приймаються правилом
		goto(resolve('/admin/submissions') + nextUrl.search + nextUrl.hash, {
			state: page.state,
			shallow: true,
			replace: true
		});
	}

	onMount(async () => {
		const sp = page.url.searchParams;
		const pParam = sp.get('period') as PeriodPreset | null;
		if (pParam && VALID_PRESETS.has(pParam)) preset = pParam;
		const fromParam = sp.get('from');
		if (fromParam) customFrom = fromParam;
		const toParam = sp.get('to');
		if (toParam) customTo = toParam;
		const vParam = sp.get('variant');
		if (vParam === 'all' || vParam === 'graduate' || vParam === 'student') variant = vParam;
		const oParam = sp.get('order');
		if (oParam === 'desc' || oParam === 'asc') order = oParam;
		if (sp.get('unique') === '1') uniquePeople = true;
		if (sp.get('rejected') === '1') includeRejected = true;
		const mParam = sp.get('master');
		if (mParam) selectedMasterId = mParam;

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
	const masterCounts = $derived(summarizeByMaster(baseRows));
	const rows = $derived(
		selectedMasterId
			? baseRows.filter((r) => resolveCourseMasters(r).some((m) => m.id === selectedMasterId))
			: baseRows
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
		<div class="hist-pills" role="group" aria-label={$t('admin.submissions.histPeriodAria')}>
			{#each HISTORY_PERIOD_PRESETS as p (p.id)}
				<button
					type="button"
					class="hist-pill"
					class:is-active={preset === p.id}
					onclick={() => {
						preset = p.id;
						syncHistoryUrl();
					}}
					data-testid="hist-preset-{p.id}-btn"
				>
					{$t(PERIOD_KEYS[p.id])}
				</button>
			{/each}
		</div>

		{#if preset === 'custom'}
			<div class="hist-dates">
				<label>{$t('admin.submissions.histFrom')} <input type="date" bind:value={customFrom} onchange={syncHistoryUrl} data-testid="hist-from-input" /></label>
				<label>{$t('admin.submissions.histTo')} <input type="date" bind:value={customTo} onchange={syncHistoryUrl} data-testid="hist-to-input" /></label>
			</div>
		{/if}

		<div class="hist-bar">
			<div class="hist-pills" role="group" aria-label={$t('admin.submissions.histVariantAria')}>
				{#each [['all', $t('admin.submissions.histVarAll')], ['graduate', $t('admin.submissions.histVarGraduate')], ['student', $t('admin.submissions.histVarStudent')]] as const as [key, label] (key)}
					<button
						type="button"
						class="hist-pill"
						class:is-active={variant === key}
						onclick={() => {
							variant = key;
							syncHistoryUrl();
						}}
					>
						{label}
					</button>
				{/each}
			</div>

			<div class="hist-toggles">
				<label class="switch-label hist-switch" data-testid="hist-unique-label">
					<input type="checkbox" class="switch-input" bind:checked={uniquePeople} onchange={syncHistoryUrl} />
					<span class="switch-slider"></span>
					<span class="switch-text">{$t('admin.submissions.histUniquePeople')}</span>
				</label>
				<label class="switch-label hist-switch" data-testid="hist-rejected-label">
					<input type="checkbox" class="switch-input" bind:checked={includeRejected} onchange={syncHistoryUrl} />
					<span class="switch-slider"></span>
					<span class="switch-text">{$t('admin.submissions.histShowRejected')}</span>
				</label>
				<button
					type="button"
					class="btn btn-outline btn-sm"
					onclick={() => {
						order = order === 'desc' ? 'asc' : 'desc';
						syncHistoryUrl();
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
				disabled={rows.length === 0}
				onclick={() => onCopy(formatHistoryReportText(rows, range.label), $t('admin.submissions.histCopySuccess'))}
				data-testid="hist-copy-report-btn"
			>
				<Copy size={15} aria-hidden="true" />
				<span>{$t('admin.submissions.histCopyReport')}</span>
			</button>
		</div>

		<div class="hist-stats">
			<div class="hist-stat">
				<strong>{rows.length}</strong>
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

		{#if masterCounts.length > 0}
			<div class="hist-masters" data-testid="hist-masters-section">
				<div class="hist-masters__head">
					<span class="hist-masters__title">{$t('admin.submissions.histMastersTitle')}</span>
					{#if selectedMasterId}
						<button
							type="button"
							class="hist-masters__clear"
							onclick={() => {
								selectedMasterId = null;
								syncHistoryUrl();
							}}
						>
							{$t('admin.submissions.histMasterAll')}
						</button>
					{/if}
				</div>
				<div class="hist-masters__list">
					{#each masterCounts as m (m.id)}
						<button
							type="button"
							class="hist-master-chip"
							class:is-active={selectedMasterId === m.id}
							onclick={() => {
								selectedMasterId = selectedMasterId === m.id ? null : m.id;
								syncHistoryUrl();
							}}
						>
							{#if m.photo}
								<img src={m.photo} alt="" class="hist-avatar hist-avatar--master" width="30" height="30" loading="lazy" decoding="async" />
							{:else}
								<span class="hist-avatar hist-avatar--fallback hist-avatar--master" aria-hidden="true">{initialsOf(m.name)}</span>
							{/if}
							<span class="hist-master-chip__name">{m.name}</span>
							<span class="hist-master-chip__count">{m.count}</span>
						</button>
					{/each}
				</div>
			</div>
		{/if}

		{#if loading}
			<p class="hist-note">{$t('admin.submissions.histLoadingArchive')}</p>
		{:else if rows.length === 0}
			<p class="hist-note">{$t('admin.submissions.histEmpty')}</p>
		{:else}
			<div class="hist-table-wrap">
				<table class="hist-table" data-testid="hist-results-list">
					<thead>
						<tr>
							<th>#</th>
							<th>{$t('admin.submissions.histColDate')}</th>
							<th>{$t('admin.submissions.histColName')}</th>
							<th>{$t('admin.submissions.histColMaster')}</th>
							<th>{$t('admin.submissions.histColRole')}</th>
							<th>{$t('admin.submissions.histColSource')}</th>
						</tr>
					</thead>
					<tbody>
						{#each rows as row, i (row.key)}
							{@const avatar = resolvePersonAvatar(row)}
							{@const masters = resolveCourseMasters(row)}
							<tr>
								<td class="hist-num">{i + 1}</td>
								<td class="hist-date">{formatDisplayDateTime(row.submittedAt)}</td>
								<td>
									<div class="hist-person">
										{#if avatar.photoUrl}
											<img src={avatar.photoUrl} alt="" class="hist-avatar" width="28" height="28" loading="lazy" decoding="async" />
										{:else}
											<span class="hist-avatar hist-avatar--fallback" aria-hidden="true">{avatar.initials}</span>
										{/if}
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
											<span>{row.name}</span>
										{/if}
									</div>
								</td>
								<td>
									{#if masters.length > 0}
										<div class="hist-row-masters">
											{#each masters as m (m.id)}
												<button
													type="button"
													class="hist-row-master"
													aria-label={m.name}
													onmouseenter={(e) => showTip(e, m.name)}
													onmouseleave={hideTip}
													onfocus={(e) => showTip(e, m.name)}
													onblur={hideTip}
													onclick={() => {
														selectedMasterId = selectedMasterId === m.id ? null : m.id;
														syncHistoryUrl();
													}}
												>
													{#if m.photo}
														<img src={m.photo} alt="" class="hist-avatar hist-avatar--master-col" width="28" height="28" loading="lazy" decoding="async" />
													{:else}
														<span class="hist-avatar hist-avatar--fallback hist-avatar--master-col" aria-hidden="true">{initialsOf(m.name)}</span>
													{/if}
												</button>
											{/each}
										</div>
									{:else}
										<span class="hist-muted">—</span>
									{/if}
								</td>
								<td class="hist-role">{row.variant === 'student' ? $t('admin.submissions.planetLabel') : $t('admin.submissions.gradYearTag', { values: { year: row.graduationYear ?? '—' } })}</td>
								<td>
									<span class="hist-src" class:is-site={row.source === 'site'}>
										{row.source === 'site' ? $t('admin.submissions.histSourceSite') : 'Google Forms'}
									</span>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>

	{#if tip}
		<span
			class="hist-tip"
			role="tooltip"
			aria-hidden="true"
			style="left: {tip.x}px; top: {tip.y}px"
		>{tip.text}</span>
	{/if}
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
	.hist-num, .hist-date, .hist-role { font-variant-numeric: tabular-nums; white-space: nowrap; }
	.hist-link { display: inline-flex; align-items: center; gap: 0.3rem; color: var(--accent-text); text-decoration: none; white-space: nowrap; }
	.hist-link :global(svg) { flex-shrink: 0; }
	.hist-link:hover { text-decoration: underline; }
	.hist-src {
		display: inline-flex;
		align-items: center;
		white-space: nowrap;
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
	.hist-muted { color: var(--color-muted-text); }

	.hist-person { display: inline-flex; align-items: center; gap: 0.55rem; }
	.hist-avatar {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		object-fit: cover;
		object-position: center 20%;
		flex-shrink: 0;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-page);
	}
	.hist-avatar--master { width: 30px; height: 30px; }
	.hist-avatar--master-col { width: 28px; height: 28px; }
	.hist-avatar--fallback {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-size: 0.68rem;
		font-weight: 700;
		color: var(--color-muted-text);
	}

	.hist-row-masters { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 0.35rem; }
	.hist-row-master {
		display: inline-flex;
		align-items: center;
		padding: 0;
		border: none;
		background: transparent;
		cursor: pointer;
		border-radius: 50%;
		transition: transform 0.16s ease;
	}
	.hist-row-master:hover,
	.hist-row-master:focus-visible {
		transform: scale(1.18);
		outline: none;
	}
	.hist-row-master:hover .hist-avatar,
	.hist-row-master:focus-visible .hist-avatar {
		border-color: var(--accent-text, var(--accent-primary));
	}

	.hist-tip {
		position: fixed;
		transform: translate(-50%, calc(-100% - 6px));
		z-index: 60;
		padding: 0.3rem 0.55rem;
		border-radius: var(--radius-sm, 6px);
		background: var(--bg-card);
		border: var(--hairline-width) solid var(--border-main);
		box-shadow: 0 8px 20px rgb(0 0 0 / 0.24);
		color: var(--text-title);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.2;
		max-width: 14rem;
		text-align: center;
		pointer-events: none;
		white-space: nowrap;
	}

	.hist-masters { display: flex; flex-direction: column; gap: 0.5rem; padding-top: 0.25rem; }
	.hist-masters__head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
	.hist-masters__title { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-muted-text); }
	.hist-masters__clear { background: none; border: none; padding: 0; font-size: 0.8rem; font-weight: 600; color: var(--accent-text); cursor: pointer; }
	.hist-masters__clear:hover { text-decoration: underline; }
	.hist-masters__list { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.hist-master-chip {
		display: inline-flex; align-items: center; gap: 0.45rem;
		padding: 0.28rem 0.65rem 0.28rem 0.32rem;
		border-radius: 9999px;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-page);
		color: var(--text-main);
		font-size: 0.82rem;
		cursor: pointer;
		transition: border-color 0.15s ease, background-color 0.15s ease;
	}
	.hist-master-chip:hover { border-color: var(--accent-primary); }
	.hist-master-chip.is-active {
		background: color-mix(in srgb, var(--accent-primary) 16%, var(--bg-page));
		border-color: var(--accent-primary);
	}
	.hist-master-chip__name { font-weight: 600; }
	.hist-master-chip__count {
		font-variant-numeric: tabular-nums;
		font-weight: 800;
		font-size: 0.76rem;
		padding: 0.08rem 0.42rem;
		border-radius: 999px;
		background: var(--accent-primary);
		color: var(--text-on-accent);
	}
</style>
