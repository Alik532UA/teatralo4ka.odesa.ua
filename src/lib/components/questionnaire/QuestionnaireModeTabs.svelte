<script lang="ts">
		import { t } from 'svelte-i18n';
		import { ADMIN_CONTACTS } from '#lib/config/contacts';
		import { staticAsset } from '#lib/utils/asset';

	export type QuestionnaireMode = 'step' | 'full' | 'text';

	interface Props {
		mode: QuestionnaireMode;
		onSelectMode: (mode: Exclude<QuestionnaireMode, 'text'>) => void;
		onOpenMessenger: () => void;
	}

	let { mode, onSelectMode, onOpenMessenger }: Props = $props();
</script>

<div class="gq__modes" role="tablist" aria-label={$t('questionnaire.modeTabAria')}>
	<button
		type="button"
		role="tab"
		aria-selected={mode === 'step'}
		class="gq__tab"
		class:is-active={mode === 'step'}
		onclick={() => onSelectMode('step')}
		data-testid="gq-mode-step-tab"
	>
		{$t('questionnaire.modeStep')}
	</button>
	<button
		type="button"
		role="tab"
		aria-selected={mode === 'full'}
		class="gq__tab"
		class:is-active={mode === 'full'}
		onclick={() => onSelectMode('full')}
		data-testid="gq-mode-full-tab"
	>
		{$t('questionnaire.modeFull')}
	</button>
	<button
		type="button"
		role="tab"
		aria-selected={mode === 'text'}
		class="gq__tab gq__tab--icon"
		class:is-active={mode === 'text'}
		onclick={onOpenMessenger}
		data-testid="gq-mode-messenger-tab"
	>
		<span class="gq__tab-icons" aria-hidden="true">
			{#each ADMIN_CONTACTS.slice(0, 3) as mc (mc.name)}
				<img src={staticAsset(`social_media/${mc.icon}`)} alt="" width="15" height="15" />
			{/each}
		</span>
		<span>{$t('questionnaire.modeMessenger')}</span>
	</button>
</div>
