<script lang="ts">
	import { t } from 'svelte-i18n';
	import { Copy, Loader2, Sparkles } from '@lucide/svelte';
	import ContactMenuBody from '../ContactMenuBody.svelte';

	interface Props {
		rawText: string;
		submitting: boolean;
		onCopyAgain: () => void;
		onSubmitText: () => void;
	}

	let {
		rawText = $bindable(),
		submitting,
		onCopyAgain,
		onSubmitText
	}: Props = $props();

	const MESSENGER_HINT = $derived($t('questionnaire.messengerHint'));
</script>

<section class="gq__card gq__two-col gq__messenger-panel" data-testid="gq-messenger-panel">
	<div class="gq__messenger-head">
		<h3>{$t('questionnaire.messengerHeading')}</h3>
		<p class="gq__muted">
			{$t('questionnaire.messengerDesc')}
		</p>
		<div class="gq__messenger-contact">
			<ContactMenuBody
				testIdPrefix="gq-messenger"
				hint={MESSENGER_HINT}
				size="large"
				greetingLayout="row"
			/>
			<button type="button" class="gq__btn gq__btn--outline" onclick={onCopyAgain} data-testid="gq-copy-text">
				<Copy size={16} aria-hidden="true" />
				<span>{$t('questionnaire.messengerCopyAgain')}</span>
			</button>
		</div>
	</div>

	<div class="gq__messenger-editor">
		<div class="gq__field">
			<label for="gq-raw-text">{$t('questionnaire.messengerRawLabel')}</label>
			<textarea
				id="gq-raw-text"
				maxlength="12000"
				bind:value={rawText}
				rows="14"
				class="gq__input gq__textarea-mono"
				data-testid="gq-raw-textarea"
			></textarea>
		</div>

		<div class="gq__submit-bar">
			<button
				type="button"
				class="gq__btn gq__btn--primary"
				disabled={submitting || rawText.trim().length < 10}
				onclick={onSubmitText}
				data-testid="gq-submit-text-btn"
			>
				{#if submitting}
					<Loader2 size={16} class="spinner" aria-hidden="true" />
					<span>{$t('questionnaire.navSubmitting')}</span>
				{:else}
					<Sparkles size={16} aria-hidden="true" />
					<span>{$t('questionnaire.messengerSendText')}</span>
				{/if}
			</button>
		</div>
	</div>
</section>
