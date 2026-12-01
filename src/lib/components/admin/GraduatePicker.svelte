<script lang="ts">
	import { Search, UserCheck, UserX, X } from 'lucide-svelte';
	import { t } from 'svelte-i18n';
	import { getGraduateById, getGraduatesSortedUk } from '$lib/data/graduateLookup';
	import { graduatePhoto } from '$lib/data/graduates';

	interface Props {
		value: string;
		onchange: (graduateId: string) => void;
		compact?: boolean;
		testId?: string;
	}

	let { value, onchange, compact = false, testId = 'admin-graduate-picker' }: Props = $props();

	const uid = $props.id();
	const listboxId = `${uid}-listbox`;
	let query = $state('');
	let open = $state(false);
	let activeIndex = $state(0);
	let rootEl = $state<HTMLElement | null>(null);

	function handleWindowPointerDown(e: PointerEvent) {
		if (open && rootEl && !rootEl.contains(e.target as Node)) {
			open = false;
		}
	}

	const selected = $derived(getGraduateById(value));

	const results = $derived.by(() => {
		const all = getGraduatesSortedUk();
		const q = query.trim().toLowerCase();
		const list = q
			? all.filter(
					(g) =>
						g.name.toLowerCase().includes(q) ||
						g.id.toLowerCase().includes(q) ||
						(g.graduationYear != null && String(g.graduationYear).includes(q))
				)
			: all;
		return list.slice(0, 14);
	});

	function selectGraduate(id: string) {
		onchange(id);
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
			selectGraduate(results[activeIndex].id);
		}
	}
</script>

<svelte:window onpointerdown={handleWindowPointerDown} />

<div bind:this={rootEl} class="gp" class:gp--compact={compact} data-testid={testId}>
	{#if selected && !open}
		<div class="gp__selected">
			{#if selected.hasPhoto}
				<img
					src={graduatePhoto(selected.slug, 96)}
					alt=""
					width="26"
					height="26"
					class="gp__avatar"
				/>
			{:else}
				<span class="gp__avatar-fallback"><UserCheck size={14} aria-hidden="true" /></span>
			{/if}
			<button
				type="button"
				class="gp__selected-btn"
				onclick={() => {
					open = true;
					query = '';
				}}
				title={$t('admin.contacts.pickerChange')}
			>
				<span class="gp__selected-name">{selected.name}</span>
				{#if selected.graduationYear}
					<span class="gp__year">{selected.graduationYear}</span>
				{/if}
			</button>
			<button
				type="button"
				class="gp__clear"
				onclick={() => selectGraduate('')}
				aria-label={$t('admin.contacts.pickerClear')}
				title={$t('admin.contacts.pickerClear')}
			>
				<X size={14} aria-hidden="true" />
			</button>
		</div>
	{:else}
		<div class="gp__search-wrap">
			<Search size={15} aria-hidden="true" />
			<input
				type="text"
				class="gp__input"
				bind:value={query}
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
					class="gp__clear"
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
		<div id={listboxId} class="gp__dropdown" role="listbox" aria-label={$t('admin.contacts.pickerListAria')}>
			<button
				type="button"
				role="option"
				aria-selected={!value}
				class="gp__option gp__option--none"
				onclick={() => selectGraduate('')}
			>
				<UserX size={14} aria-hidden="true" />
				<span>{$t('admin.contacts.pickerNone')}</span>
			</button>
			{#if results.length === 0}
				<div class="gp__empty">{$t('admin.contacts.pickerEmpty')}</div>
			{:else}
				{#each results as g, idx (g.id)}
					<button
						type="button"
						role="option"
						aria-selected={g.id === value}
						class="gp__option"
						class:is-highlighted={idx === activeIndex}
						class:is-chosen={g.id === value}
						onclick={() => selectGraduate(g.id)}
					>
						<span class="gp__opt-name">{g.name}</span>
						{#if g.graduationYear}
							<span class="gp__year">{g.graduationYear}</span>
						{/if}
					</button>
				{/each}
			{/if}
		</div>
	{/if}
</div>

<style>
	.gp { position: relative; width: 100%; }
	.gp__selected, .gp__search-wrap {
		display: flex; align-items: center; gap: 0.5rem; min-height: 2.55rem; padding: 0.35rem 0.65rem;
		border-radius: 0.7rem; border: var(--hairline-width) solid var(--border-main); background: var(--bg-page); color: var(--text-main);
	}
	.gp--compact .gp__selected, .gp--compact .gp__search-wrap { min-height: 2.15rem; padding: 0.22rem 0.55rem; font-size: 0.85rem; }
	.gp__search-wrap:focus-within { border-color: var(--accent-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 22%, transparent); }
	.gp__input { flex: 1; min-width: 0; border: none; background: transparent; color: var(--text-main); font: inherit; }
	.gp__input:focus:not(:focus-visible) { outline: none; }
	.gp__avatar { width: 26px; height: 26px; border-radius: 9999px; object-fit: cover; flex-shrink: 0; }
	.gp__avatar-fallback {
		display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 9999px; flex-shrink: 0;
		background: color-mix(in srgb, var(--accent-primary) 18%, transparent); color: var(--accent-text);
	}
	.gp__selected-btn {
		flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 0.45rem;
		border: none; background: transparent; color: inherit; font: inherit; font-weight: 500; padding: 0; text-align: left; cursor: pointer;
	}
	.gp__selected-name, .gp__opt-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.gp__year {
		font-size: 0.78rem; font-weight: 600; padding: 0.08rem 0.45rem; border-radius: 9999px; flex-shrink: 0;
		background: color-mix(in srgb, var(--accent-primary) 15%, transparent); color: var(--accent-text);
	}
	.gp__clear {
		display: inline-grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: 9999px;
		border: none; background: transparent; color: var(--text-muted); cursor: pointer; flex-shrink: 0;
	}
	.gp__clear:hover { color: var(--text-main); background: color-mix(in srgb, var(--border-main) 45%, transparent); }
	.gp__dropdown {
		position: absolute; top: calc(100% + 0.35rem); left: 0; right: 0; z-index: 30; max-height: 250px; overflow-y: auto;
		padding: 0.3rem; border-radius: 0.85rem; border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card); box-shadow: 0 14px 32px rgb(0 0 0 / 0.35); display: flex; flex-direction: column; gap: 0.15rem;
	}
	.gp__option {
		width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
		padding: 0.48rem 0.65rem; border: none; border-radius: 0.55rem; background: transparent;
		color: var(--text-main); font: inherit; font-size: 0.88rem; text-align: left; cursor: pointer;
	}
	.gp__option--none { justify-content: flex-start; color: var(--text-muted); border-bottom: var(--hairline-width) solid var(--border-main); margin-bottom: 0.15rem; border-radius: 0.55rem 0.55rem 0 0; }
	.gp__option:hover, .gp__option.is-highlighted { background: color-mix(in srgb, var(--accent-primary) 16%, transparent); }
	.gp__option.is-chosen { font-weight: 700; }
	.gp__empty { padding: 0.65rem; text-align: center; font-size: 0.85rem; color: var(--text-muted); }
</style>
