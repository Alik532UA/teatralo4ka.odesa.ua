<script lang="ts">
	import { Check, MessageSquareText } from '@lucide/svelte';
	import { t } from 'svelte-i18n';
	import { toast } from '#lib/controllers/toast.svelte';

	interface Props {
		/** Готовий текст повідомлення (`welcomeMessage`). */
		text: string;
	}

	let { text }: Props = $props();

	/** Щойно скопійоване — на мить замість значка галочка. */
	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => () => clearTimeout(timer));

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
			clearTimeout(timer);
			timer = setTimeout(() => (copied = false), 2000);
			toast.success($t('admin.contacts.welcomeCopied'));
		} catch {
			toast.error($t('admin.contacts.welcomeCopyError'));
		}
	}
</script>

<!-- У підказці — сам текст: видно, що саме піде людині, ще до натискання. -->
<button
	type="button"
	class="welcome-btn"
	onclick={copy}
	aria-label={$t('admin.contacts.copyWelcome')}
	title={text}
	data-testid="admin-contact-copy-welcome-btn"
>
	{#if copied}
		<Check size={15} aria-hidden="true" />
	{:else}
		<MessageSquareText size={15} aria-hidden="true" />
	{/if}
</button>

<style>
	/* Той самий вигляд, що в олівця й кошика поруч (`.ch-icon-btn` на сторінці контактів). */
	.welcome-btn {
		display: inline-grid;
		place-items: center;
		width: 2.1rem;
		height: 2.1rem;
		border-radius: 9999px;
		border: var(--hairline-width) solid var(--border-main);
		background: transparent;
		color: var(--text-main);
		cursor: pointer;
		transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
	}

	.welcome-btn:hover {
		border-color: var(--accent-primary);
		background: color-mix(in srgb, var(--accent-primary) 12%, transparent);
		color: var(--accent-text);
	}
</style>
