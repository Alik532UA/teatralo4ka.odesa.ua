<script lang="ts">
	import { EyeOff, Lock } from 'lucide-svelte';
	import { onMount } from 'svelte';
	import ContactActionChips from '$lib/components/ContactActionChips.svelte';
	import { graduateContactsService } from '$lib/services/graduateContacts.svelte';
	import { privateContactsVisibility } from '$lib/services/privateContactsVisibility.svelte';

	interface Props {
		graduateId: string;
	}

	let { graduateId }: Props = $props();

	onMount(() => {
		graduateContactsService.initViewerListener();
	});

	$effect(() => {
		if (
			graduateContactsService.authResolved &&
			graduateContactsService.canView &&
			privateContactsVisibility.visible &&
			graduateId
		) {
			void graduateContactsService.ensureForGraduate(graduateId);
		}
	});

	const contact = $derived(graduateContactsService.cachedForGraduate(graduateId));
	const hasAny = $derived(
		Boolean(
			contact &&
				(contact.phones.length > 0 || contact.telegrams.length > 0 || Boolean(contact.note))
		)
	);
</script>

{#if graduateContactsService.canView && privateContactsVisibility.visible && contact && hasAny}
	<section class="priv-contacts" aria-label="Приватні контакти для адмінів" data-testid="graduate-private-contacts-section">
		<div class="priv-contacts__head">
			<span class="priv-contacts__badge">
				<Lock size={12} aria-hidden="true" />
				<span>Адмін · Приватно</span>
			</span>
			<button
				type="button"
				class="priv-contacts__hide"
				onclick={() => privateContactsVisibility.setVisible(false)}
				title="Приховати приватні контакти на сторінках випускників"
				aria-label="Приховати приватні контакти на сторінках випускників"
				data-testid="graduate-private-contacts-hide-btn"
			>
				<EyeOff size={13} aria-hidden="true" />
			</button>
		</div>

		<ContactActionChips
			phones={contact.phones}
			telegrams={contact.telegrams}
			hiddenTelegramPhones={contact.hiddenTelegramPhones}
			tone="galaxy"
			layout="column"
			testIdPrefix="graduate-private-contact"
		/>

		{#if contact.note}
			<p class="priv-contacts__note">{contact.note}</p>
		{/if}
	</section>
{/if}

<style>
	.priv-contacts {
		width: 100%; margin: 0.35rem 0 0.75rem; padding: 0.55rem 0.7rem; border-radius: 0.85rem;
		border: 1px dashed color-mix(in srgb, var(--galaxy-accent, #7dd3fc) 45%, transparent);
		background: color-mix(in srgb, var(--galaxy-card-bg, rgb(12 18 38 / 0.65)) 85%, transparent);
		display: flex; flex-direction: column; gap: 0.45rem;
	}
	.priv-contacts__head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
	.priv-contacts__badge {
		display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.7rem;
		font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; color: var(--galaxy-accent, #7dd3fc);
	}
	.priv-contacts__hide {
		display: inline-grid; place-items: center; padding: 0.2rem; border: none; border-radius: 0.4rem;
		background: transparent; color: var(--galaxy-muted, #94a3b8); cursor: pointer;
	}
	.priv-contacts__hide:hover { color: var(--galaxy-text, #f8fafc); background: color-mix(in srgb, var(--galaxy-accent, #7dd3fc) 15%, transparent); }
	.priv-contacts__note { margin: 0; font-size: 0.75rem; line-height: 1.35; color: var(--galaxy-muted, #cbd5e1); text-align: left; }
</style>
