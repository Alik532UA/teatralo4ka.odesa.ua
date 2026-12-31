<script lang="ts" module>
	export interface ConfirmAction {
		/** Ключ для ідентифікатора тесту. */
		id: string;
		label: string;
		/** `primary` — головна дія, `plain` — звичайна кнопка, `ghost` — тиха («Закрити»). */
		kind: 'primary' | 'plain' | 'ghost';
		run: () => void;
	}
</script>

<script lang="ts">
	import { fade } from 'svelte/transition';
	import { focusTrap } from '#lib/utils/focusTrap';

	interface Props {
		title: string;
		lead?: string;
		/** Короткий перелік під текстом: що саме ще не підтверджено. */
		items?: readonly string[];
		/** Перша кнопка отримує фокус, тож безпечну дію ставимо першою. */
		actions: readonly ConfirmAction[];
		onClose: () => void;
	}

	let { title, lead, items = [], actions, onClose }: Props = $props();

	function onBackdropClick(event: MouseEvent) {
		if (event.target === event.currentTarget) onClose();
	}
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && onClose()} />

<!--
	Вікно підтвердження замість «мертвої» кнопки: вимкнена кнопка мовчить, а
	людина, яка боїться натиснути зайве, не здогадується, чого їй бракує. Тут
	кнопка завжди натискається й пояснює, а виходить вікно будь-яким способом:
	«Назад», Escape або натиск поза ним.
	Анімація лише на появу (`in:`): вихідна затримала б видалення з DOM, а разом із
	нею і повернення фокуса пасткою, яке тоді перебило б перехід до потрібної галочки.
-->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" in:fade={{ duration: 120 }} onclick={onBackdropClick}>
	<div
		class="box"
		role="dialog"
		aria-modal="true"
		aria-labelledby="teacher-guide-confirm-title"
		{@attach focusTrap()}
		data-testid="teacher-guide-confirm-section"
	>
		<h2 id="teacher-guide-confirm-title" data-testid="teacher-guide-confirm-title">{title}</h2>
		{#if lead}<p class="tg-lead" data-testid="teacher-guide-confirm-text">{lead}</p>{/if}
		{#if items.length}
			<ul class="tg-list" data-testid="teacher-guide-confirm-list">
				{#each items as item (item)}<li>{item}</li>{/each}
			</ul>
		{/if}
		<div class="actions">
			{#each actions as action (action.id)}
				<button
					type="button"
					class="tg-btn"
					class:tg-btn--primary={action.kind === 'primary'}
					class:tg-btn--ghost={action.kind === 'ghost'}
					data-testid="teacher-guide-confirm-{action.id}-btn"
					onclick={action.run}
				>
					{action.label}
				</button>
			{/each}
		</div>
	</div>
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: var(--z-modal-backdrop);
		display: grid;
		place-items: center;
		padding: 1rem;
		background: color-mix(in srgb, var(--bg-surface) 35%, transparent);
		backdrop-filter: blur(4px) brightness(0.55);
	}
	.box {
		display: grid;
		gap: 0.9rem;
		width: min(100%, 26rem);
		max-height: 90dvh;
		overflow-y: auto;
		padding: 1.25rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 0.75rem;
		background: var(--bg-card);
		color: var(--text-main);
	}
	h2 {
		margin: 0;
		color: var(--text-title);
		font-size: 1.25rem;
		line-height: 1.3;
	}
	.actions {
		display: grid;
		gap: 0.6rem;
		margin-top: 0.25rem;
	}
</style>
