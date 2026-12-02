<script lang="ts">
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

	const MESSENGER_HINT = 'Привіт!) Щоб надіслати анкету\n— напиши мені';
</script>

<section class="gq__card gq__two-col gq__messenger-panel" data-testid="gq-messenger-panel">
	<div class="gq__messenger-head">
		<h3>Заповнення у месенджері або текстом</h3>
		<p class="gq__muted">
			Шаблон анкети вже скопійовано в буфер обміну. Ви можете вставити його у повідомлення адміністратору через зручний месенджер або відредагувати праворуч й надіслати прямо на сайт — модератор сам усе опрацює.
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
				<span>Скопіювати шаблон ще раз</span>
			</button>
		</div>
	</div>

	<div class="gq__messenger-editor">
		<div class="gq__field">
			<label for="gq-raw-text">Або дозаповніть тут у текстовому вигляді та надішліть на сайт:</label>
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
					<span>Надсилаємо…</span>
				{:else}
					<Sparkles size={16} aria-hidden="true" />
					<span>Надіслати текстом на сайт</span>
				{/if}
			</button>
		</div>
	</div>
</section>
