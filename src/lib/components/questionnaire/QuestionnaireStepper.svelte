<script lang="ts">
	import { t } from 'svelte-i18n';
	export type StepNum = 1 | 2 | 3 | 4 | 5 | 6;

	interface Props {
		labels: ReadonlyArray<readonly [StepNum, string]>;
		step: StepNum;
		onSelect: (step: StepNum) => void;
	}

	let { labels, step, onSelect }: Props = $props();
	let containerEl: HTMLElement | undefined = $state();

	$effect(() => {
		if (!containerEl) return;
		const active = containerEl.querySelector<HTMLElement>(`[data-step="${step}"]`);
		if (!active) return;
		const maxScroll = Math.max(0, containerEl.scrollWidth - containerEl.clientWidth);
		if (maxScroll <= 0) return;
		const activeRect = active.getBoundingClientRect();
		const containerRect = containerEl.getBoundingClientRect();
		const centeredLeft =
			containerEl.scrollLeft +
			(activeRect.left - containerRect.left) -
			(containerRect.width - activeRect.width) / 2;
		const targetLeft = Math.min(maxScroll, Math.max(0, centeredLeft));
		containerEl.scrollTo?.({ left: targetLeft, behavior: 'smooth' });
	});
</script>

<div
	bind:this={containerEl}
	class="gq__stepper"
	style="--gq-steps:{labels.length}"
	aria-label={$t('questionnaire.stepperAria')}
>
	{#each labels as [num, label], i (num)}
		<button
			type="button"
			class="gq__step-dot"
			class:is-active={step === num}
			class:is-done={step > num}
			data-step={num}
			data-num={i + 1}
			onclick={() => onSelect(num)}
			data-testid="gq-step-nav-{num}-btn"
		>
			{label}
		</button>
	{/each}
</div>
