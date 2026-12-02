<script lang="ts">
	import { ArrowLeft, ArrowRight, ExternalLink, Loader2, Sparkles } from '@lucide/svelte';

	type StepNum = 1 | 2 | 3 | 4 | 5 | 6;

	interface Props {
		mode: 'step' | 'full';
		step: StepNum;
		minStep?: StepNum;
		activeYear: number | null;
		showFooterNote: boolean;
		fallbackFormUrl: string;
		submitting: boolean;
		nextReady?: boolean;
		onStepChange: (next: StepNum) => void;
		onStartNewPerson: () => void;
		onSubmit: () => void;
	}

	let {
		mode,
		step,
		minStep = 1,
		activeYear,
		showFooterNote,
		fallbackFormUrl,
		submitting,
		nextReady = true,
		onStepChange,
		onStartNewPerson,
		onSubmit
	}: Props = $props();
</script>

<div class="gq__bottom">
	<div class="gq__nav">
		{#if mode === 'step'}
			<button
				type="button"
				class="gq__btn gq__btn--outline"
				disabled={step <= minStep}
				onclick={() => onStepChange(Math.max(minStep, step - 1) as StepNum)}
				data-testid="gq-prev-step-btn"
			>
				<ArrowLeft size={16} aria-hidden="true" /><span>Назад</span>
			</button>
			{#if step === 1}
				<button
					type="button"
					class="gq__btn gq__btn--outline gq__skip-year-btn"
					onclick={onStartNewPerson}
					data-testid="gq-skip-year-btn"
				>
					{activeYear === null ? 'Заповнити без вибору року' : 'Мене немає в списку / заповнити вручну'}
				</button>
			{/if}
		{/if}
		{#if mode === 'step' && step < 6}
			<button
				type="button"
				class="gq__btn {nextReady ? 'gq__btn--primary' : 'gq__btn--outline'}"
				onclick={() => onStepChange(Math.min(6, step + 1) as StepNum)}
				data-testid="gq-next-step-btn"
			>
				<span>Далі</span><ArrowRight size={16} aria-hidden="true" />
			</button>
		{:else}
			<button
				type="button"
				class="gq__btn gq__btn--primary gq__submit-btn"
				disabled={submitting}
				onclick={onSubmit}
				data-testid="gq-submit-btn"
			>
				{#if submitting}
					<Loader2 size={16} class="spinner" aria-hidden="true" /><span>Надсилаємо…</span>
				{:else}
					<Sparkles size={16} aria-hidden="true" /><span>Надіслати анкету</span>
				{/if}
			</button>
		{/if}
	</div>

	{#if showFooterNote}
		<div class="gq__footer">
			<p class="gq__muted">
				Чим більше полів заповнено, тим швидше заявка буде оброблена модератором. Проблеми з формою?
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a href={fallbackFormUrl} target="_blank" rel="noopener noreferrer" data-testid="gq-fallback-google-link">
					Відкрити резервну Google-форму <ExternalLink size={12} aria-hidden="true" />
				</a>
			</p>
		</div>
	{/if}
</div>
