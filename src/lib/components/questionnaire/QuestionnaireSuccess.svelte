<script lang="ts">
	import { t } from 'svelte-i18n';
	import { Check, Copy } from '@lucide/svelte';
	import { resolve } from '$app/paths';
	import type { SubmissionVariant } from '#lib/schemas/submissions';

	interface Props {
		variant: SubmissionVariant;
		onCopyText: () => void;
		onReset: () => void;
		onclose?: () => void;
	}

	let { variant, onCopyText, onReset, onclose }: Props = $props();
</script>

<div class="gq__success" data-testid="gq-success-panel">
	<div class="gq__success-icon"><Check size={38} aria-hidden="true" /></div>
	<h3><span class="gq__phrase">{$t('questionnaire.successTitle1')}</span> <span class="gq__phrase">{$t('questionnaire.successTitle2')}</span></h3>
	<p>
		{$t('questionnaire.successDescPrefix')}
		{#if variant === 'student'}<a href={resolve('/projects/creativity-planet')} data-testid="gq-success-planet-link">{$t('questionnaire.successDescPlanetLink')}</a>.{:else}{$t('questionnaire.successDescGalaxy')}{/if}
	</p>
	<p class="gq__muted">{variant === 'student' ? $t('questionnaire.successShareStudent') : $t('questionnaire.successShareGraduate')}</p>
	<div class="gq__success-actions">
		<button type="button" class="gq__btn gq__btn--primary" onclick={onCopyText} data-testid="gq-success-copy-btn">
			<Copy size={16} aria-hidden="true" /><span>{$t('questionnaire.successCopyBtn')}</span>
		</button>
		<button type="button" class="gq__btn gq__btn--outline" onclick={onReset} data-testid="gq-success-reset-btn">{$t('questionnaire.successResetBtn')}</button>
		{#if onclose}<button type="button" class="gq__btn gq__btn--outline" onclick={onclose} data-testid="gq-success-dismiss-btn">{$t('questionnaire.successCloseBtn')}</button>{/if}
	</div>
</div>
