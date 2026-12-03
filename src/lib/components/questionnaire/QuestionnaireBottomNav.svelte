<script lang="ts">
	import { t } from 'svelte-i18n';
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
				<ArrowLeft size={16} aria-hidden="true" /><span>{$t('questionnaire.navBack')}</span>
			</button>
			{#if step === 1}
				<button
					type="button"
					class="gq__btn gq__btn--outline gq__skip-year-btn"
					onclick={onStartNewPerson}
					data-testid="gq-skip-year-btn"
				>
					{activeYear === null ? $t('questionnaire.navStartNoYear') : $t('questionnaire.navStartManual')}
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
				<span>{$t('questionnaire.navNext')}</span><ArrowRight size={16} aria-hidden="true" />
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
					<Loader2 size={16} class="spinner" aria-hidden="true" /><span>{$t('questionnaire.navSubmitting')}</span>
				{:else}
					<Sparkles size={16} aria-hidden="true" /><span>{$t('questionnaire.navSubmit')}</span>
				{/if}
			</button>
		{/if}
	</div>

	{#if showFooterNote}
		<div class="gq__footer">
			<p class="gq__muted">
				{$t('questionnaire.navFooterNote')}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a href={fallbackFormUrl} target="_blank" rel="noopener noreferrer" data-testid="gq-fallback-google-link">
					{$t('questionnaire.headerFallbackLink')} <ExternalLink size={12} aria-hidden="true" />
				</a>
			</p>
		</div>
	{/if}
</div>
