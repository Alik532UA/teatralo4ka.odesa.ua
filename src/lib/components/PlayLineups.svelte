<script lang="ts" module>
	import type { ResolvedPathname } from '$app/types';

	/** Одна людина в колонці складу — уже готова до показу. */
	export interface LineupCard {
		key: string;
		name: string;
		photo: string | null;
		subtitle: string | null;
		href?: ResolvedPathname;
		onclick?: () => void;
		testid: string;
	}
</script>

<script lang="ts">
	import { t } from 'svelte-i18n';
	import GroupPersonCard from '#lib/components/GroupPersonCard.svelte';

	/**
	 * Склади поруч, колонка на склад; хто грав в усіх — по центру під ними.
	 *
	 * Рядок сітки — це РОЛЬ: переліки йдуть в одному порядку, тож двоє виконавців
	 * тієї самої ролі стоять один навпроти одного. `null` — місце людини, яка
	 * просила себе не показувати: воно порожнє, щоб пари нижче не зсунулися.
	 */
	interface Props {
		lineups: readonly { title: string; cards: readonly (LineupCard | null)[] }[];
		shared: readonly LineupCard[];
	}

	let { lineups, shared }: Props = $props();

	const rows = $derived(Math.max(0, ...lineups.map((lineup) => lineup.cards.length)));
</script>

{#snippet card(person: LineupCard, index: number)}
	<GroupPersonCard
		name={person.name}
		photo={person.photo}
		subtitle={person.subtitle}
		href={person.href}
		onclick={person.onclick}
		testid={person.testid}
		{index}
		compact
	/>
{/snippet}

<div class="lineups" style="--columns: {lineups.length}; --rows: {rows + 1}">
	{#each lineups as lineup, column (lineup.title)}
		<section class="lineups__column" data-testid="play-lineup-section-{column}">
			<h3 class="lineups__title">{lineup.title}</h3>
			<ul class="lineups__list" data-testid="play-lineup-list-{column}">
				{#each lineup.cards as person, row (person?.key ?? row)}
					<li>
						{#if person}{@render card(person, row)}{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

{#if shared.length > 0}
	<section class="shared" data-testid="play-lineup-shared-section">
		<h3 class="lineups__title">{$t('galaxy.playBothLineups')}</h3>
		<ul class="shared__list" data-testid="play-lineup-shared-list">
			{#each shared as person, index (person.key)}
				<li>{@render card(person, rows + index)}</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	/*
	 * Спільні рядки через `subgrid`: довге прізвище робить вищою всю пару, а не
	 * одну картку, тож ролі навпроти не розʼїжджаються.
	 */
	.lineups {
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		grid-template-rows: repeat(var(--rows), auto);
		column-gap: 0.9rem;
		row-gap: 0.6rem;
	}

	.lineups__column,
	.lineups__list {
		display: grid;
		grid-template-rows: subgrid;
		grid-row: span var(--rows);
		min-width: 0;
	}

	.lineups__list {
		grid-row: 2 / -1;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.lineups__title {
		margin: 0;
		color: var(--text-title);
		font-size: 1rem;
		font-weight: 700;
		text-align: center;
	}

	.shared {
		margin: 1.2rem auto 0;
		width: min(100%, 26rem);
	}

	.shared__list {
		display: grid;
		gap: 0.6rem;
		margin: 0.6rem 0 0;
		padding: 0;
		list-style: none;
	}

	@media (max-width: 480px) {
		.lineups {
			column-gap: 0.5rem;
		}

		.shared {
			width: min(100%, 14rem);
		}
	}
</style>
