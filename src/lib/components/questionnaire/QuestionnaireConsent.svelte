<script lang="ts">
	import { t } from 'svelte-i18n';
	import { ShieldCheck } from '@lucide/svelte';

	interface Props {
		consentSelf: boolean;
		consentParents: boolean;
		onChange?: () => void;
	}

	let {
		consentSelf = $bindable(),
		consentParents = $bindable(),
		onChange
	}: Props = $props();
</script>

<fieldset class="gq__card gq__consent" data-testid="gq-consent-panel">
	<legend class="gq__label">
		<ShieldCheck size={15} aria-hidden="true" />
		<span>{$t('questionnaire.consentTitle')}</span>
	</legend>
	<label class="switch-label gq__switch-label">
		<input type="checkbox" class="switch-input" bind:checked={consentSelf} onchange={onChange} data-testid="gq-consent-self-checkbox" />
		<span class="switch-slider"></span>
		<span class="switch-text">{$t('questionnaire.consentSelf')}</span>
	</label>
	<label class="switch-label gq__switch-label">
		<input type="checkbox" class="switch-input" bind:checked={consentParents} onchange={onChange} data-testid="gq-consent-parents-checkbox" />
		<span class="switch-slider"></span>
		<span class="switch-text">{$t('questionnaire.consentParents')}</span>
	</label>
</fieldset>

<style>
	.gq__consent {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		margin: 0;
		min-width: 0;
	}
	.gq__consent legend {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		float: left;
		width: 100%;
		padding: 0;
	}
</style>
