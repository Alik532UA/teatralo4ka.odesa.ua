<script lang="ts">
	import { Search, UserCheck, UserX, X } from '@lucide/svelte';
	import { t } from 'svelte-i18n';
	import {
		getPeopleSortedUk,
		getPersonByKey,
		matchesPersonQuery,
		type PersonEntry
	} from '#lib/data/personLookup';
	import { personRoleBadge } from '#lib/utils/personLabels';

	type PickerTab = 'all' | 'graduate' | 'student' | 'master' | 'other';

	interface Props {
		value: string;
		onchange: (personKey: string, person?: PersonEntry) => void;
		compact?: boolean;
		testId?: string;
	}

	let { value, onchange, compact = false, testId = 'admin-person-picker' }: Props = $props();

	const uid = $props.id();
	const listboxId = `${uid}-listbox`;
	let query = $state('');
	let open = $state(false);
	let tab = $state<PickerTab>('all');
	let activeIndex = $state(0);
	let rootEl = $state<HTMLElement | null>(null);

	function handleWindowPointerDown(e: PointerEvent) {
		if (open && rootEl && !rootEl.contains(e.target as Node)) {
			open = false;
		}
	}

	const selected = $derived(getPersonByKey(value));

	function matchesTab(p: PersonEntry, currentTab: PickerTab): boolean {
		if (currentTab === 'all') return true;
		if (currentTab === 'other') return p.categories.includes('expert') || p.categories.includes('friend');
		return p.categories.includes(currentTab);
	}

	const results = $derived.by(() => {
		const all = getPeopleSortedUk();
		const q = query.trim();
		const filtered = all.filter((p) => matchesTab(p, tab) && (!q || matchesPersonQuery(p, q)));
		return filtered.slice(0, 18);
	});

	function selectPerson(person: PersonEntry | null) {
		onchange(person?.key ?? '', person ?? undefined);
		query = '';
		open = false;
		activeIndex = 0;
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
			open = true;
			return;
		}
		if (!open) return;
		if (e.key === 'Escape') {
			open = false;
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			activeIndex = Math.min(results.length - 1, activeIndex + 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			activeIndex = Math.max(0, activeIndex - 1);
		} else if (e.key === 'Enter' && results[activeIndex]) {
			e.preventDefault();
			selectPerson(results[activeIndex]);
		}
	}
</script>

<svelte:window onpointerdown={handleWindowPointerDown} />

<div bind:this={rootEl} class="pp" class:pp--compact={compact} data-testid={testId}>
	{#if selected && !open}
		<div class="pp__selected">
			{#if selected.avatarUrl}
				<img src={selected.avatarUrl} alt="" width="26" height="26" class="pp__avatar" />
			{:else}
				<span class="pp__avatar-fallback"><UserCheck size={14} aria-hidden="true" /></span>
			{/if}
			<button
				type="button"
				class="pp__selected-btn"
				onclick={() => {
					open = true;
					query = '';
					activeIndex = 0;
				}}
				title={$t('admin.contacts.pickerChange')}
			>
				<span class="pp__selected-name">{selected.name}</span>
				<span class="pp__badge">{personRoleBadge(selected, $t)}</span>
			</button>
			<button
				type="button"
				class="pp__clear"
				onclick={() => selectPerson(null)}
				aria-label={$t('admin.contacts.pickerClear')}
				title={$t('admin.contacts.pickerClear')}
			>
				<X size={14} aria-hidden="true" />
			</button>
		</div>
	{:else}
		<div class="pp__search-wrap">
			<Search size={15} aria-hidden="true" />
			<input
				type="text"
				class="pp__input"
				bind:value={query}
				oninput={() => (activeIndex = 0)}
				placeholder={selected ? selected.name : $t('admin.contacts.pickerPlaceholder')}
				onfocus={() => (open = true)}
				onkeydown={handleKeydown}
				role="combobox"
				aria-expanded={open}
				aria-controls={listboxId}
				aria-autocomplete="list"
				aria-label={$t('admin.contacts.pickerSearchAria')}
			/>
			{#if query || (open && selected)}
				<button
					type="button"
					class="pp__clear"
					onclick={() => {
						query = '';
						if (selected) open = false;
					}}
					aria-label={$t('common.close')}
					title={$t('admin.contacts.pickerCloseSearch')}
				>
					<X size={14} aria-hidden="true" />
				</button>
			{/if}
		</div>
	{/if}

	{#if open}
		<div class="pp__panel">
			<div class="pp__tabs" role="group" aria-label={$t('admin.contacts.pickerCategoryAria')}>
				{#each [
					['all', $t('admin.contacts.filterAll')],
					['graduate', $t('admin.contacts.catGraduates')],
					['student', $t('admin.contacts.catStudents')],
					['master', $t('admin.contacts.catMasters')],
					['other', $t('admin.contacts.catOther')]
				] as const as [key, lbl] (key)}
					<button
						type="button"
						class="pp__tab"
						class:is-active={tab === key}
						onclick={() => {
							tab = key;
							activeIndex = 0;
						}}
						data-testid={`${testId}-tab-${key}`}
					>
						{lbl}
					</button>
				{/each}
			</div>
			<div id={listboxId} class="pp__dropdown" role="listbox" aria-label={$t('admin.contacts.pickerListAria')}>
				<button
					type="button"
					role="option"
					aria-selected={!value}
					class="pp__option pp__option--none"
					onclick={() => selectPerson(null)}
				>
					<UserX size={14} aria-hidden="true" />
					<span>{$t('admin.contacts.pickerNone')}</span>
				</button>
				{#if results.length === 0}
					<div class="pp__empty">{$t('admin.contacts.pickerEmpty')}</div>
				{:else}
					{#each results as p, idx (p.key)}
						<button
							type="button"
							role="option"
							aria-selected={p.key === value}
							class="pp__option"
							class:is-highlighted={idx === activeIndex}
							class:is-chosen={p.key === value}
							onclick={() => selectPerson(p)}
						>
							<span class="pp__opt-left">
								{#if p.avatarUrl}
									<img src={p.avatarUrl} alt="" width="22" height="22" class="pp__opt-avatar" />
								{:else}
									<span class="pp__opt-initial" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>
								{/if}
								<span class="pp__opt-name">{p.name}</span>
							</span>
							<span class="pp__opt-meta">
								{#if p.visibility === 'direct'}
									<span class="pp__badge pp__badge--muted">{$t('admin.contacts.badgeDirect')}</span>
								{/if}
								<span class="pp__badge">{personRoleBadge(p, $t)}</span>
							</span>
						</button>
					{/each}
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.pp { position: relative; width: 100%; }
	.pp__selected, .pp__search-wrap {
		display: flex; align-items: center; gap: 0.5rem; min-height: 2.55rem; padding: 0.35rem 0.65rem;
		border-radius: 0.7rem; border: var(--hairline-width) solid var(--border-main); background: var(--bg-page); color: var(--text-main);
	}
	.pp--compact .pp__selected, .pp--compact .pp__search-wrap { min-height: 2.15rem; padding: 0.22rem 0.55rem; font-size: 0.85rem; }
	.pp__search-wrap:focus-within { border-color: var(--accent-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 22%, transparent); }
	.pp__input { flex: 1; min-width: 0; border: none; background: transparent; color: var(--text-main); font: inherit; }
	.pp__input:focus,
	.pp__input:focus-visible { outline: none; }
	.pp__avatar { width: 26px; height: 26px; border-radius: 9999px; object-fit: cover; flex-shrink: 0; }
	.pp__avatar-fallback {
		display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 9999px; flex-shrink: 0;
		background: color-mix(in srgb, var(--accent-primary) 18%, transparent); color: var(--accent-text);
	}
	.pp__selected-btn {
		flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 0.45rem;
		border: none; background: transparent; color: inherit; font: inherit; font-weight: 500; padding: 0; text-align: left; cursor: pointer;
	}
	.pp__selected-name, .pp__opt-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.pp__badge {
		font-size: 0.74rem; font-weight: 600; padding: 0.08rem 0.45rem; border-radius: 9999px; flex-shrink: 0;
		background: color-mix(in srgb, var(--accent-primary) 15%, transparent); color: var(--accent-text); white-space: nowrap;
	}
	.pp__badge--muted { background: color-mix(in srgb, var(--text-muted) 15%, transparent); color: var(--text-muted); }
	.pp__clear {
		display: inline-grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: 9999px;
		border: none; background: transparent; color: var(--text-muted); cursor: pointer; flex-shrink: 0;
	}
	.pp__clear:hover { color: var(--text-main); background: color-mix(in srgb, var(--border-main) 45%, transparent); }
	.pp__panel {
		position: absolute; top: calc(100% + 0.35rem); left: 0; right: 0; z-index: 30;
		border-radius: 0.85rem; border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card); box-shadow: 0 14px 32px rgb(0 0 0 / 0.35); overflow: hidden;
	}
	.pp__tabs {
		display: flex; flex-wrap: wrap; gap: 0.25rem; padding: 0.4rem 0.45rem;
		border-bottom: var(--hairline-width) solid var(--border-main); background: var(--bg-page);
	}
	.pp__tab {
		padding: 0.18rem 0.5rem; border-radius: 9999px; border: var(--hairline-width) solid transparent;
		background: transparent; color: var(--text-muted); font: inherit; font-size: 0.74rem; font-weight: 600; cursor: pointer;
	}
	.pp__tab:hover { color: var(--text-main); }
	.pp__tab.is-active { background: color-mix(in srgb, var(--accent-primary) 18%, transparent); color: var(--accent-text); border-color: color-mix(in srgb, var(--accent-primary) 38%, transparent); }
	.pp__dropdown { max-height: 240px; overflow-y: auto; padding: 0.3rem; display: flex; flex-direction: column; gap: 0.15rem; }
	.pp__option {
		width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
		padding: 0.42rem 0.6rem; border: none; border-radius: 0.55rem; background: transparent;
		color: var(--text-main); font: inherit; font-size: 0.86rem; text-align: left; cursor: pointer;
	}
	.pp__opt-left { display: flex; align-items: center; gap: 0.45rem; min-width: 0; flex: 1; }
	.pp__opt-avatar { width: 22px; height: 22px; border-radius: 9999px; object-fit: cover; flex-shrink: 0; }
	.pp__opt-initial {
		display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 9999px; flex-shrink: 0;
		font-size: 0.72rem; font-weight: 700; background: color-mix(in srgb, var(--accent-primary) 14%, transparent); color: var(--accent-text);
	}
	.pp__opt-meta { display: inline-flex; align-items: center; gap: 0.25rem; flex-shrink: 0; }
	.pp__option--none { justify-content: flex-start; color: var(--text-muted); border-bottom: var(--hairline-width) solid var(--border-main); margin-bottom: 0.15rem; border-radius: 0.55rem 0.55rem 0 0; }
	.pp__option:hover, .pp__option.is-highlighted { background: color-mix(in srgb, var(--accent-primary) 16%, transparent); }
	.pp__option.is-chosen { font-weight: 700; }
	.pp__empty { padding: 0.65rem; text-align: center; font-size: 0.85rem; color: var(--text-muted); }
</style>
