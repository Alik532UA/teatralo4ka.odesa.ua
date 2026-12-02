<script lang="ts">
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
	<h3><span class="gq__phrase">Дякуємо!</span> <span class="gq__phrase">Анкету надіслано</span></h3>
	<p>
		Протягом місяця ваша заявка буде перевірена модератором та опублікована на сайті
		{#if variant === 'student'}<a href={resolve('/projects/creativity-planet')} data-testid="gq-success-planet-link">Планети Творчості</a>.{:else}Галактики випускників — Одеська театральна школа.{/if}
	</p>
	<p class="gq__muted">Знайдіть {variant === 'student' ? 'учня' : 'випускника'}, який ще не заповнив анкету, та поділіться посиланням на цю форму!</p>
	<div class="gq__success-actions">
		<button type="button" class="gq__btn gq__btn--primary" onclick={onCopyText} data-testid="gq-success-copy-btn">
			<Copy size={16} aria-hidden="true" /><span>Скопіювати копію текстом</span>
		</button>
		<button type="button" class="gq__btn gq__btn--outline" onclick={onReset} data-testid="gq-success-reset-btn">Доповнити або заповнити ще</button>
		{#if onclose}<button type="button" class="gq__btn gq__btn--outline" onclick={onclose} data-testid="gq-success-dismiss-btn">Закрити</button>{/if}
	</div>
</div>
