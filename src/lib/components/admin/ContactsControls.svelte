<script lang="ts">
	import { ArrowUpDown, GraduationCap, Search, Users } from '@lucide/svelte';
	import { t } from 'svelte-i18n';
	import Select from '#lib/components/ui/Select.svelte';
	import type { SelectOption } from '#lib/components/ui/select';
	import type { PersonCategory } from '#lib/data/personLookup';
	import type { ContactFilterMode, ContactMasterOption, ContactSortMode } from '#lib/utils/graduateContactsView';

	interface Props {
		queryText: string;
		filterMode: ContactFilterMode;
		categoryFilter?: PersonCategory | '';
		masterFilter: string;
		sortMode: ContactSortMode;
		filterCounts: Record<ContactFilterMode, number>;
		masters: ContactMasterOption[];
	}

	let {
		queryText = $bindable(),
		filterMode = $bindable(),
		categoryFilter = $bindable(''),
		masterFilter = $bindable(),
		sortMode = $bindable(),
		filterCounts,
		masters
	}: Props = $props();

	const categorySelectOptions = $derived<SelectOption[]>([
		{ value: '', label: $t('admin.contacts.filterAllCategories') },
		{ value: 'graduate', label: $t('admin.contacts.catGraduates') },
		{ value: 'student', label: $t('admin.contacts.catStudents') },
		{ value: 'master', label: $t('admin.contacts.catMastersFull') },
		{ value: 'expert', label: $t('admin.contacts.catExperts') },
		{ value: 'friend', label: $t('admin.contacts.catFriends') }
	]);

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
	<div class="ch-top-row">
		<label class="ch-search">
			<Search size={16} aria-hidden="true" />
			<input type="search" bind:value={queryText} placeholder={$t('admin.contacts.searchPlaceholder')} aria-label={$t('admin.contacts.searchPlaceholder')} />
		</label>
		<div class="ch-selects">
			<div class="ch-select-wrap">
				<Select
					value={categoryFilter}
					options={categorySelectOptions}
					testId="admin-contacts-category-select"
					ariaLabel={$t('admin.contacts.filterCategoryAria')}
					onchange={(v) => (categoryFilter = v as PersonCategory | '')}
					class="ch-select"
				>
					{#snippet leading()}
						<Users size={15} aria-hidden="true" />
					{/snippet}
				</Select>
			</div>
			<div class="ch-select-wrap">
				<Select
					bind:value={masterFilter}
					options={masterSelectOptions}
					testId="admin-contacts-master-select"
					ariaLabel={$t('admin.contacts.filterMasterAria')}
					class="ch-select"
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
					class="ch-select"
				>
					{#snippet leading()}
						<ArrowUpDown size={15} aria-hidden="true" />
					{/snippet}
				</Select>
			</div>
		</div>
	</div>
	<div class="ch-filters">
		{#each [
			['all', $t('admin.contacts.filterAll')],
			['phone', $t('admin.contacts.filterPhone')],
			['telegram', $t('admin.contacts.filterTelegram')],
			['no-form', $t('admin.contacts.filterNoForm')],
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
	.ch-controls { display: flex; flex-direction: column; gap: 0.7rem; margin-bottom: 1.25rem; }
	.ch-top-row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
	.ch-search {
		display: flex; align-items: center; gap: 0.5rem; flex: 1 1 260px; min-width: 220px;
		padding: 0.45rem 0.85rem; border-radius: 9999px; border: var(--hairline-width) solid var(--border-main); background: var(--bg-card);
	}
	.ch-search:focus-within {
		border-color: var(--accent-primary);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 22%, transparent);
	}
	.ch-search input { border: none; background: transparent; color: var(--text-main); width: 100%; font: inherit; }
	.ch-search input:focus,
	.ch-search input:focus-visible { outline: none; }
	.ch-selects { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; flex: 0 1 auto; max-width: 100%; }
	.ch-select-wrap { flex: 0 1 auto; min-width: 0; max-width: 250px; }
	.ch-select-wrap :global(.ch-select) {
		border-radius: 9999px; padding: 0.46rem 0.85rem;
		border: var(--hairline-width) solid var(--border-main); background: var(--bg-card);
		color: var(--text-main); font-size: 0.86rem; font-weight: 500;
	}
	.ch-select-wrap :global(.ch-select:hover:not(:disabled)),
	.ch-select-wrap :global(.ch-select.open) { border-color: var(--accent-primary); }
	.ch-select-wrap :global(.ch-select .sel-leading) { color: var(--text-muted); opacity: 1; }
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
