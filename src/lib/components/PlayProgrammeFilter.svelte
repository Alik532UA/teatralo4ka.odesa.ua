<script lang="ts">
	import { t } from 'svelte-i18n';
	import type { PlayProgrammeItem } from '#lib/data/plays';

	/**
	 * Кнопки «увесь склад / уривок» над складом вечора з номерами.
	 *
	 * Кнопка номера без жодного імені лишається видимою й неактивною: так видно і
	 * сам уривок, і те, що про нього ще не сказали.
	 */
	interface Props {
		/** Обраний номер; `null` — увесь склад. */
		selected: string | null;
		items: readonly { item: PlayProgrammeItem; count: number }[];
		total: number;
		/** Скільки людей назвали вечір, а не уривок. */
		withoutItem: number;
		noItemKey: string;
	}

	let { selected = $bindable(), items, total, withoutItem, noItemKey }: Props = $props();
</script>

<div class="filters" role="group" aria-label={$t('galaxy.playProgrammeFilter')}>
	<button
		type="button"
		class="filters__btn"
		class:filters__btn--on={selected === null}
		aria-pressed={selected === null}
		onclick={() => (selected = null)}
		data-testid="play-programme-filter-btn-all"
	>
		{$t('galaxy.playProgrammeAll')}
		<span class="filters__count">{total}</span>
	</button>
	{#each items as { item, count } (item.id)}
		<button
			type="button"
			class="filters__btn"
			class:filters__btn--on={selected === item.id}
			class:filters__btn--guess={item.fromProfile}
			aria-pressed={selected === item.id}
			disabled={count === 0}
			onclick={() => (selected = item.id)}
			data-testid="play-programme-filter-btn-{item.id}"
		>
			{item.title}
			<span class="filters__count">{count}</span>
		</button>
	{/each}
	{#if withoutItem > 0}
		<button
			type="button"
			class="filters__btn"
			class:filters__btn--on={selected === noItemKey}
			aria-pressed={selected === noItemKey}
			onclick={() => (selected = noItemKey)}
			data-testid="play-programme-filter-btn-other"
		>
			{$t('galaxy.playCastNoItem')}
			<span class="filters__count">{withoutItem}</span>
		</button>
	{/if}
</div>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0 0 1rem;
	}

	.filters__btn {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		/* 24px — мінімум WCAG 2.2 AA; кнопок буває під десяток у рядок. */
		min-height: 28px;
		padding: 0.2rem 0.7rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 999px;
		background: var(--bg-card);
		color: var(--text-main);
		font: inherit;
		font-size: 0.82rem;
		cursor: pointer;
		transition:
			background var(--transition-fast),
			border-color var(--transition-fast),
			color var(--transition-fast);
	}

	.filters__btn:hover:not(:disabled),
	.filters__btn:focus-visible {
		border-color: var(--accent-primary);
		color: var(--text-title);
	}

	.filters__btn--on {
		background: var(--accent-primary);
		border-color: var(--accent-primary);
		color: var(--text-on-accent);
	}

	/*
	 * Номер, у якому ще нікого не назвали, лишається ВИДИМИМ і неактивним: так
	 * видно і сам уривок, і те, що про нього ще не сказали. Прибрати його —
	 * означало б приховати половину вечора.
	 */
	.filters__btn:disabled {
		opacity: 0.45;
		cursor: default;
	}

	/* Номер, відомий лише зі слів випускника, а не з переліку школи. */
	.filters__btn--guess {
		font-style: italic;
	}

	.filters__count {
		opacity: 0.7;
		font-variant-numeric: tabular-nums;
	}
</style>
