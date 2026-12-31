<script lang="ts">
	import { Check } from '@lucide/svelte';
	import type { Progress } from '#lib/data/teacherGuideFlow';

	interface Props {
		progress: Progress;
		/** Натискання на пройдений пункт: повернутися на цей крок. */
		onSelect: (id: string) => void;
	}

	let { progress, onSelect }: Props = $props();

	const total = $derived(progress.steps.length);
	const label = $derived(progress.steps[progress.current]?.label ?? '');
</script>

<!--
	Степер «Крок N з M», як в анкетах випускників і Планети творчості. Пройдені
	пункти — кнопки: можна повернутися на будь-який із них, не лише на попередній.
	Вперед степер не веде: відео мусять бути позначені, а форма подана, перш ніж
	просити доступ, тож майбутні пункти лишаються звичайним підписом.
-->
<nav class="progress" aria-label="Кроки" data-testid="teacher-guide-progress-section">
	<p class="count" data-testid="teacher-guide-progress-text">
		Крок {progress.current + 1} з {total}<span class="count-label">: {label}</span>
	</p>
	<ol class="steps" data-testid="teacher-guide-progress-list">
		{#each progress.steps as step, i (step.id)}
			{@const done = i < progress.current}
			<li
				class="step"
				class:is-done={done}
				class:is-current={i === progress.current}
				aria-current={i === progress.current ? 'step' : undefined}
				data-testid="teacher-guide-progress-{step.id}-item"
			>
				{#if done}
					<button
						type="button"
						class="hit"
						aria-label="Повернутися до кроку: {step.label}"
						data-testid="teacher-guide-progress-{step.id}-btn"
						onclick={() => onSelect(step.id)}
					>
						<span class="dot" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
						<span class="name" aria-hidden="true">{step.label}</span>
					</button>
				{:else}
					<span class="hit">
						<span class="dot" aria-hidden="true">{i + 1}</span>
						<span class="name">{step.label}</span>
					</span>
				{/if}
			</li>
		{/each}
	</ol>
</nav>

<style>
	.progress {
		container-type: inline-size;
		display: grid;
		gap: 0.4rem;
		margin: 0 0 1rem;
	}
	.count {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.9rem;
		font-weight: 600;
	}
	.count-label {
		display: none;
		color: var(--text-title);
	}
	.steps {
		display: flex;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.step {
		position: relative;
		flex: 1 1 0;
		min-width: 0;
		color: var(--text-muted);
		font-size: 0.85rem;
		text-align: center;
	}
	/* «Ділянка натискання»: кнопка для пройденого пункту, звичайний рядок для решти. */
	.hit {
		display: grid;
		justify-items: center;
		gap: 0.35rem;
		width: 100%;
		padding: 0.25rem 0.25rem 0.4rem;
		border: 0;
		border-radius: 0.5rem;
		background: none;
		color: inherit;
		font: inherit;
		text-align: center;
	}
	button.hit {
		cursor: pointer;
	}
	button.hit:hover .name {
		color: var(--accent-text);
		text-decoration: underline;
	}
	button.hit:hover .dot {
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-primary) 35%, transparent);
	}
	button.hit:focus-visible {
		outline: 2px solid var(--accent-primary);
		outline-offset: 2px;
	}
	/* Лінія між кружечками: від центру цього до центру попереднього. */
	.step + .step::before {
		content: '';
		position: absolute;
		top: 1.125rem;
		right: 50%;
		width: 100%;
		height: 2px;
		background: var(--border-main);
	}
	.step.is-done + .step::before {
		background: var(--accent-primary);
	}
	.dot {
		position: relative;
		z-index: 1;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border: 2px solid var(--border-main);
		border-radius: var(--radius-full);
		background: var(--bg-surface);
		font-size: 0.8rem;
		font-weight: 700;
	}
	.is-done .dot {
		border-color: var(--accent-primary);
		background: var(--accent-primary);
		color: var(--text-on-accent);
	}
	.is-current {
		color: var(--text-title);
		font-weight: 700;
	}
	.is-current .dot {
		border-color: var(--accent-primary);
		color: var(--accent-text);
	}
	.name {
		max-width: 100%;
		overflow-wrap: anywhere;
	}

	/* Вузький блок: замість кружечків із назвами — смужки й підпис «Крок 2 з 5: Відео». */
	@container (max-width: 34rem) {
		.count-label {
			display: inline;
		}
		/* Смужка тонка, а ділянка натискання від 44 px; зайвий простір забираємо мінусом. */
		.steps {
			gap: 0.3rem;
			margin-block: -1rem;
		}
		.hit {
			align-content: center;
			gap: 0;
			min-height: 44px;
			padding: 0;
		}
		.hit::after {
			content: '';
			display: block;
			width: 100%;
			height: 0.4rem;
			border-radius: var(--radius-full);
			background: var(--border-main);
		}
		.is-done .hit::after,
		.is-current .hit::after {
			background: var(--accent-primary);
		}
		.step + .step::before {
			display: none;
		}
		.dot,
		.name {
			display: none;
		}
	}
</style>
