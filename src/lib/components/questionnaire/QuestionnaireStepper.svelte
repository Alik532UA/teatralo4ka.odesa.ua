<script lang="ts">
	export type StepNum = 1 | 2 | 3 | 4 | 5 | 6;

	interface Props {
		labels: ReadonlyArray<readonly [StepNum, string]>;
		step: StepNum;
		onSelect: (step: StepNum) => void;
	}

	let { labels, step, onSelect }: Props = $props();
</script>

<div class="gq__stepper" style="--gq-steps:{labels.length}" aria-label="Прогрес заповнення">
	{#each labels as [num, label] (num)}
		<button
			type="button"
			class="gq__step-dot"
			class:is-active={step === num}
			class:is-done={step > num}
			onclick={() => onSelect(num)}
			data-testid="gq-step-nav-{num}-btn"
		>
			{label}
		</button>
	{/each}
</div>
