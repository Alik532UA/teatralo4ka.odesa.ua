<script lang="ts">
	import { ArrowUpDown, GraduationCap, Search } from 'lucide-svelte';
	import { t } from 'svelte-i18n';
	import Select from '$lib/components/ui/Select.svelte';
	import type { SelectOption } from '$lib/components/ui/select';
	import type { ContactFilterMode, ContactMasterOption, ContactSortMode } from '$lib/utils/graduateContactsView';

	interface Props {
		queryText: string;
		filterMode: ContactFilterMode;
		masterFilter: string;
		sortMode: ContactSortMode;
		filterCounts: Record<ContactFilterMode, number>;
		masters: ContactMasterOption[];
	}

	let {
		queryText = $bindable(),
		filterMode = $bindable(),
		masterFilter = $bindable(),
		sortMode = $bindable(),
		filterCounts,
		masters
	}: Props = $props();

	const masterSelectOptions = $derived<SelectOption[]>([
		{ value: '', label: $t('admin.contacts.filterAllMasters') },
		...masters.map((m) => ({ value: m.id, label: `${m.name} (${m.count})` }))
	]);

	const sortSelectOptions = $derived<SelectOption[]>([
		{ value: 'name-asc', label: $t('admin.contacts.sortNameAsc') },
		{ value: 'name-desc', label: $t('admin.contacts.sortNameDesc') },
		{ value: 'year-desc', label: $t('admin.contacts.sortYearDesc') },
		{ value: 'year-asc', label: $t('admin.contacts.sortYearAsc') }
	]);
</script>

<div class="ch-controls">
	<label class="ch-search">
		<Search size={16} aria-hidden="true" />
		<input type="search" bind:value={queryText} placeholder={$t('admin.contacts.searchPlaceholder')} />
	</label>
	<div class="ch-selects">
		<div class="ch-select-wrap">
			<Select
				bind:value={masterFilter}
				options={masterSelectOptions}
				testId="admin-contacts-master-select"
				ariaLabel={$t('admin.contacts.filterMasterAria')}
				compact
			>
				{#snippet leading()}
					<GraduationCap size={15} aria-hidden="true" />
				{/snippet}
			</Select>
		</div>
		<div class="ch-select-wrap">
			<Select
				value={sortMode}
				options={sortSelectOptions}
				testId="admin-contacts-sort-select"
				ariaLabel={$t('admin.contacts.sortLabel')}
				onchange={(v) => (sortMode = v as ContactSortMode)}
				compact
			>
				{#snippet leading()}
					<ArrowUpDown size={15} aria-hidden="true" />
				{/snippet}
			</Select>
		</div>
	</div>
	<div class="ch-filters">
		{#each [
			['all', $t('admin.contacts.filterAll')],
			['phone', $t('admin.contacts.filterPhone')],
			['telegram', $t('admin.contacts.filterTelegram')],
			['unlinked', $t('admin.contacts.filterUnlinked')]
		] as const as [key, lbl] (key)}
			<button type="button" class="ch-pill" class:is-active={filterMode === key} onclick={() => (filterMode = key)}>
				<span>{lbl}</span>
				<span class="ch-pill__count">{filterCounts[key]}</span>
			</button>
		{/each}
	</div>
</div>

<style>
	.ch-controls { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; justify-content: space-between; margin-bottom: 1.25rem; }
	.ch-search {
		display: flex; align-items: center; gap: 0.5rem; flex: 1 1 260px; max-width: 440px;
		padding: 0.45rem 0.8rem; border-radius: 9999px; border: var(--hairline-width) solid var(--border-main); background: var(--bg-card);
	}
	.ch-search:focus-within {
		border-color: var(--accent-primary);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 22%, transparent);
	}
	.ch-search input { border: none; background: transparent; color: var(--text-main); width: 100%; font: inherit; }
	.ch-search input:focus:not(:focus-visible) { outline: none; }
	.ch-selects { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
	.ch-select-wrap { min-width: 195px; max-width: 260px; flex: 1 1 195px; }
	.ch-filters { display: flex; flex-wrap: wrap; gap: 0.45rem; }
	.ch-pill {
		display: inline-flex; align-items: center; gap: 0.4rem;
		padding: 0.35rem 0.6rem 0.35rem 0.8rem; border-radius: 9999px;
		border: var(--hairline-width) solid var(--border-main); background: var(--bg-card);
		color: var(--text-main); cursor: pointer; font-weight: 500;
	}
	.ch-pill__count {
		display: inline-grid; place-items: center; min-width: 1.35rem; height: 1.35rem; padding: 0 0.35rem;
		border-radius: 9999px; font-size: 0.74rem; font-weight: 700; font-variant-numeric: tabular-nums;
		background: color-mix(in srgb, var(--accent-primary) 15%, var(--bg-page)); color: var(--accent-text);
	}
	.ch-pill.is-active { background: var(--accent-primary); color: var(--text-on-accent); border-color: var(--accent-primary); }
	.ch-pill.is-active .ch-pill__count { background: color-mix(in srgb, var(--text-on-accent) 20%, transparent); color: var(--text-on-accent); }
</style>
