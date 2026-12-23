<script lang="ts">
	import { t } from 'svelte-i18n';
	import { SvelteSet } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { ExternalLink } from '@lucide/svelte';
	import { containingBlockOffset } from '#lib/utils/dropdownPlace';
	import { formatDisplayDateTime } from '#lib/services/submissionsHistory';
	import {
		initialsOf,
		type EnrichedHistoryRow,
		type MasterSubmissionCount
	} from '#lib/services/submissionsHistoryAvatars';

	interface Props {
		rows: EnrichedHistoryRow[];
		masterStats: MasterSubmissionCount[];
		selectedMasterId: string | null;
		onSelectMaster: (id: string | null) => void;
		onOpen: (submissionId: string) => void;
	}

	let { rows, masterStats, selectedMasterId, onSelectMaster, onOpen }: Props = $props();

	/* Двадцять викладачів-чипів займали кілька екранів телефона. */
	const CHIPS = 6;
	let allMasters = $state(false);
	const shownMasters = $derived(
		allMasters ? masterStats : masterStats.filter((m, i) => i < CHIPS || m.id === selectedMasterId)
	);

	const brokenAvatars = new SvelteSet<string>();
	let tip = $state<{ text: string; x: number; y: number } | null>(null);

	function markBroken(url: string | undefined) {
		if (url) brokenAvatars.add(url);
	}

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
</script>

{#if masterStats.length > 0}
	<div class="hist-masters" data-testid="hist-masters-section">
		<div class="hist-masters__head">
			<span class="hist-masters__title">{$t('admin.submissions.histMastersTitle')}</span>
			{#if selectedMasterId}
				<button
					type="button"
					class="hist-masters__clear"
					onclick={() => onSelectMaster(null)}
				>
					{$t('admin.submissions.histMasterAll')}
				</button>
			{/if}
		</div>
		<div class="hist-masters__list">
			{#each shownMasters as m (m.id)}
				<button
					type="button"
					class="hist-master-chip"
					class:is-active={selectedMasterId === m.id}
					aria-pressed={selectedMasterId === m.id}
					onclick={() => onSelectMaster(selectedMasterId === m.id ? null : m.id)}
				>
					{#if m.photo && !brokenAvatars.has(m.photo)}
						<img
							src={m.photo}
							alt=""
							width="30"
							height="30"
							loading="lazy"
							decoding="async"
							class="hist-avatar hist-avatar--master"
							onerror={() => markBroken(m.photo)}
						/>
					{:else}
						<span class="hist-avatar hist-avatar--fallback hist-avatar--master" aria-hidden="true">{initialsOf(m.name)}</span>
					{/if}
					<span class="hist-master-chip__name">{m.name}</span>
					<span class="hist-master-chip__count">{m.count}</span>
				</button>
			{/each}
			{#if masterStats.length > CHIPS}
				<button type="button" class="hist-masters__clear" aria-expanded={allMasters} onclick={() => (allMasters = !allMasters)} data-testid="hist-masters-more-btn">
					{allMasters ? $t('admin.submissions.histLess') : $t('admin.submissions.histMore', { values: { count: masterStats.length - shownMasters.length } })}
				</button>
			{/if}
		</div>
	</div>
{/if}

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
			{#each rows as { row, photoUrl, initials, masters }, i (row.key)}
				<tr>
					<td class="hist-num" data-label="#">{i + 1}</td>
					<td class="hist-date">{formatDisplayDateTime(row.submittedAt)}</td>
					<td>
						<div class="hist-person">
							{#if photoUrl && !brokenAvatars.has(photoUrl)}
								<img
									src={photoUrl}
									alt=""
									width="28"
									height="28"
									loading="lazy"
									decoding="async"
									class="hist-avatar"
									onerror={() => markBroken(photoUrl)}
								/>
							{:else}
								<span class="hist-avatar hist-avatar--fallback" aria-hidden="true">{initials}</span>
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
										onclick={() => onSelectMaster(selectedMasterId === m.id ? null : m.id)}
									>
										{#if m.photo && !brokenAvatars.has(m.photo)}
											<img
												src={m.photo}
												alt=""
												width="28"
												height="28"
												loading="lazy"
												decoding="async"
												class="hist-avatar hist-avatar--master-col"
												onerror={() => markBroken(m.photo)}
											/>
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
						{#if row.submissionId}
							<button type="button" class="hist-masters__clear hist-open" onclick={() => onOpen(row.submissionId ?? '')} data-testid="hist-open-btn-{i}">
								{$t('admin.submissions.histOpen')}
							</button>
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

{#if tip}
	<span
		class="hist-tip"
		role="tooltip"
		aria-hidden="true"
		style="left: {tip.x}px; top: {tip.y}px"
	>{tip.text}</span>
{/if}

<style>
	.hist-masters { display: flex; flex-direction: column; gap: 0.5rem; padding-top: 0.25rem; }
	.hist-masters__head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
	.hist-masters__title { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-muted-text); }
	.hist-masters__clear { background: none; border: none; padding: 0; font-size: 0.8rem; font-weight: 600; color: var(--accent-text); cursor: pointer; }
	.hist-masters__clear:hover { text-decoration: underline; }
	.hist-open { margin-left: 0.6rem; }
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
	.hist-table-wrap { overflow-x: auto; }
	.hist-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
	.hist-table th, .hist-table td {
		padding: 0.5rem 0.65rem;
		border-bottom: var(--hairline-width) solid var(--border-main);
		text-align: left;
	}
	.hist-table th { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-muted-text); }
	.hist-num, .hist-date, .hist-role { font-variant-numeric: tabular-nums; white-space: nowrap; }
	.hist-person { display: inline-flex; align-items: center; gap: 0.55rem; white-space: nowrap; }
	.hist-link { display: inline-flex; min-height: 24px; align-items: center; gap: 0.3rem; color: var(--accent-text); text-decoration: none; white-space: nowrap; }
	.hist-link :global(svg) { flex-shrink: 0; }
	.hist-link:hover { text-decoration: underline; }
	.hist-avatar {
		width: 28px; height: 28px; border-radius: 50%; object-fit: cover; object-position: center 20%;
		flex-shrink: 0; border: var(--hairline-width) solid var(--border-main); background: var(--bg-page);
	}
	.hist-avatar--master { width: 30px; height: 30px; }
	.hist-avatar--master-col { width: 28px; height: 28px; }
	.hist-avatar--fallback {
		display: inline-flex; align-items: center; justify-content: center;
		font-size: 0.68rem; font-weight: 700; color: var(--color-muted-text);
	}
	.hist-row-masters { display: inline-flex; align-items: center; flex-wrap: nowrap; gap: 0.35rem; }
	.hist-row-master {
		display: inline-flex; align-items: center; padding: 0; border: none; background: transparent;
		cursor: pointer; border-radius: 50%; transition: transform 0.16s ease;
	}
	.hist-row-master:hover, .hist-row-master:focus-visible { transform: scale(1.18); outline: none; }
	.hist-row-master:hover .hist-avatar, .hist-row-master:focus-visible .hist-avatar { border-color: var(--accent-text, var(--accent-primary)); }
	.hist-muted { color: var(--color-muted-text); }
	@media (max-width: 700px) {
		/* Таблиця на 1000 px у смузі 300 px — кожен запис стає карткою. */
		.hist-table thead, .hist-num { display: none; }
		.hist-table, .hist-table tbody, .hist-table td { display: block; }
		.hist-table tr { display: flex; flex-direction: column; gap: 0.35rem; padding: 0.75rem 0; border-bottom: var(--hairline-width) solid var(--border-main); }
		.hist-table td { padding: 0; border: none; }
		.hist-person, .hist-link { white-space: normal; }
		.hist-row-masters { flex-wrap: wrap; }
		.hist-row-master { min-width: 44px; justify-content: center; }
	}
	.hist-src {
		display: inline-flex; align-items: center; white-space: nowrap; font-size: 0.76rem;
		padding: 0.14rem 0.5rem; border-radius: 999px; border: var(--hairline-width) solid var(--border-main); color: var(--color-muted-text);
	}
	.hist-src.is-site {
		background: color-mix(in srgb, var(--accent-primary) 14%, transparent);
		border-color: color-mix(in srgb, var(--accent-primary) 40%, var(--border-main));
		color: var(--accent-text);
	}
	.hist-tip {
		position: fixed; transform: translate(-50%, calc(-100% - 6px)); z-index: 60;
		padding: 0.3rem 0.55rem; border-radius: var(--radius-sm, 6px);
		background: var(--bg-card); border: var(--hairline-width) solid var(--border-main);
		box-shadow: 0 8px 20px rgb(0 0 0 / 0.24); color: var(--text-title);
		font-size: 0.75rem; font-weight: 600; line-height: 1.2; max-width: 14rem;
		text-align: center; pointer-events: none; white-space: nowrap;
	}
</style>
