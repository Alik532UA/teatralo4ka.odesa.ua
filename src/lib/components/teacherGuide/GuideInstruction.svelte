<script lang="ts">
	import { FILL_STEPS, REPORT_CARDS_NOTE } from '#lib/data/teacherGuideInstructions';
	import GuideFaq from './GuideFaq.svelte';
	import GuideMessageFormat from './GuideMessageFormat.svelte';
	import GuidePercentTables from './GuidePercentTables.svelte';

	/** Лише для ідентифікатора тесту: одну інструкцію показують у двох кроках. */
	let { scope }: { scope: 'fill' | 'remind' } = $props();
</script>

<!--
	Уся інструкція на сторінці, а не в Google Документах: викладач не виходить
	читати її в окрему вкладку чи програму, з якої не вміє повернутися. Розділи
	згорнуті (довгий текст лякає), перший, найпотрібніший, розгортається сам.
-->
<details class="tg-more" data-testid="teacher-guide-{scope}-instruction-section">
	<summary data-testid="teacher-guide-{scope}-instruction-toggle">Докладна інструкція</summary>

	<div class="sections">
		<details class="tg-more" open>
			<summary data-testid="teacher-guide-{scope}-steps-toggle">Як заповнити таблицю, по кроках</summary>
			<ol class="steps" data-testid="teacher-guide-{scope}-steps-list">
				{#each FILL_STEPS as step (step.id)}
					<li data-testid="teacher-guide-{scope}-step-{step.id}-item">
						{step.text}
						{#if step.subs}
							<ul class="tg-list">
								{#each step.subs as sub (sub)}<li>{sub}</li>{/each}
							</ul>
						{/if}
					</li>
				{/each}
			</ol>
		</details>

		<details class="tg-more">
			<summary data-testid="teacher-guide-{scope}-percent-toggle">Таблиці відсотків</summary>
			<GuidePercentTables />
		</details>

		<details class="tg-more">
			<summary data-testid="teacher-guide-{scope}-faq-toggle">Часті запитання</summary>
			<GuideFaq />
		</details>

		<details class="tg-more">
			<summary data-testid="teacher-guide-{scope}-message-toggle">
				Таблиця не виходить? Надішліть оцінки повідомленням
			</summary>
			<GuideMessageFormat />
		</details>

		<details class="tg-more">
			<summary data-testid="teacher-guide-{scope}-cards-toggle">Про табелі</summary>
			<ul class="tg-list cards" data-testid="teacher-guide-{scope}-cards-list">
				{#each REPORT_CARDS_NOTE as line (line)}<li>{line}</li>{/each}
			</ul>
		</details>
	</div>
</details>

<style>
	.sections {
		display: grid;
		gap: 0.25rem;
		padding-left: 0.75rem;
		border-left: 2px solid var(--border-main);
	}
	.steps {
		display: grid;
		gap: 0.75rem;
		margin: 0.25rem 0 0.5rem;
		padding-left: 1.6rem;
		list-style: decimal;
		line-height: 1.5;
	}
	/* Глобальні стилі сайту роблять `li` жирними; в інструкції це читається як суцільний заголовок. */
	.steps li {
		font-weight: 400;
	}
	.steps > li::marker {
		color: var(--text-title);
		font-weight: 700;
	}
	.steps ul {
		margin-top: 0.4rem;
		font-size: 0.95rem;
	}
	.cards {
		margin: 0.25rem 0 0.5rem;
	}
</style>
