<script lang="ts">
	import { t } from 'svelte-i18n';
	import { ui } from '#lib/controllers/ui.svelte';

	/** `sfx` відрізняє мобільну панель від десктопної в локаторах. */
	let { sfx }: { sfx: string } = $props();
</script>

<!-- Пара в формі радіо, як і сусідні: кожна кнопка зі своїм значенням. -->
<div class="dropdown-group-unified" data-testid="settings-font{sfx}-fieldset">
	<span class="dropdown-label-unified">{$t('settings.font')}</span>
	<div class="dropdown-options-unified" data-testid="settings-font{sfx}-options-list">
		<button
			class="dropdown-opt-unified"
			class:active={ui.zakonFont}
			onclick={() => ui.setZakonFont(true)}
			aria-pressed={ui.zakonFont}
			data-testid="font-zakon{sfx}-btn">Zakon</button
		>
		<button
			class="dropdown-opt-unified"
			class:active={!ui.zakonFont}
			onclick={() => ui.setZakonFont(false)}
			aria-pressed={!ui.zakonFont}
			data-testid="font-previous{sfx}-btn">{$t('settings.fontPrevious')}</button
		>
	</div>
</div>
