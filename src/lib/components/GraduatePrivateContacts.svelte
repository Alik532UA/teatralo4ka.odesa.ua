<script lang="ts">
	import { EyeOff, Lock, Phone } from '@lucide/svelte';
	import { onDestroy, onMount } from 'svelte';
	import { t } from 'svelte-i18n';
	import ContactActionChips from '#lib/components/ContactActionChips.svelte';
	import { graduateContactsService } from '#lib/services/graduateContacts.svelte';
	import { privateContactsVisibility } from '#lib/services/privateContactsVisibility.svelte';
	import { containingBlockOffset, placePanel } from '#lib/utils/dropdownPlace';

	interface Props {
		graduateId?: string;
		docId?: string;
		asListItem?: boolean;
		tone?: 'galaxy' | 'admin';
		align?: 'center' | 'start';
	}

	let { graduateId, docId, asListItem = false, tone = 'galaxy', align = 'center' }: Props = $props();
	const targetId = $derived(docId ?? graduateId ?? '');

	let wrapper = $state<HTMLElement | null>(null);
	let trigger = $state<HTMLButtonElement | null>(null);
	let hovered = $state(false);
	let pinned = $state(false);
	let closeTimer: ReturnType<typeof setTimeout> | null = null;
	let pos = $state({ left: 0, top: 0, minWidth: 260, maxWidth: 320, maxHeight: 260, above: false });

	const open = $derived(hovered || pinned);

	onMount(() => {
		graduateContactsService.initViewerListener();
	});

	onDestroy(() => {
		clearCloseTimer();
	});

	$effect(() => {
		if (targetId) {
			pinned = false;
			hovered = false;
		}
	});

	$effect(() => {
		if (
			graduateContactsService.authResolved &&
			graduateContactsService.canView &&
			privateContactsVisibility.visible &&
			targetId
		) {
			void graduateContactsService.ensureForDoc(targetId);
		}
	});

	const contact = $derived(graduateContactsService.cachedForDoc(targetId));
	const hasAny = $derived(
		Boolean(
			contact &&
				(contact.phones.length > 0 || contact.telegrams.length > 0 || Boolean(contact.note))
		)
	);

	function clearCloseTimer() {
		if (closeTimer) {
			clearTimeout(closeTimer);
			closeTimer = null;
		}
	}

	function place() {
		if (!trigger || typeof window === 'undefined') return;
		const rect = trigger.getBoundingClientRect();
		const off = containingBlockOffset(trigger);
		const raw = placePanel(
			{
				top: rect.top,
				bottom: rect.bottom,
				left: rect.left + rect.width / 2 - 140,
				width: rect.width
			},
			{ width: window.innerWidth, height: window.innerHeight },
			{ minWidth: 260, maxWidthCap: 320, preferredHeight: 260 }
		);
		pos = {
			left: raw.left - off.x,
			top: raw.above ? rect.top - 8 - off.y : raw.top - off.y,
			minWidth: raw.minWidth,
			maxWidth: raw.maxWidth,
			maxHeight: raw.maxHeight,
			above: raw.above
		};
	}

	function handleEnter() {
		clearCloseTimer();
		place();
		hovered = true;
	}

	function handleLeave() {
		clearCloseTimer();
		closeTimer = setTimeout(() => {
			hovered = false;
		}, 200);
	}

	function handleToggle() {
		clearCloseTimer();
		if (pinned) {
			pinned = false;
			hovered = false;
		} else {
			place();
			pinned = true;
		}
	}

	function handleWindowKeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			pinned = false;
			hovered = false;
			trigger?.focus();
		}
	}

	function handleWindowClick(e: MouseEvent) {
		if (open && wrapper && e.target instanceof Node && !wrapper.contains(e.target)) {
			pinned = false;
			hovered = false;
		}
	}

	function handleViewportChange() {
		if (open) place();
	}
</script>

<svelte:window
	onkeydown={handleWindowKeydown}
	onclick={handleWindowClick}
	onresize={handleViewportChange}
	onscroll={handleViewportChange}
/>

{#snippet triggerAndTooltip()}
	<!-- Обгортка ловить hover для утримання тултіпу при переході курсора на підказку; клавіатура й клік — на кнопці всередині. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="priv-anchor"
		bind:this={wrapper}
		onmouseenter={handleEnter}
		onmouseleave={handleLeave}
	>
		<button
			type="button"
			class="priv-social-trigger"
			class:priv-social-trigger--admin={tone === 'admin'}
			class:is-open={open}
			bind:this={trigger}
			onclick={handleToggle}
			aria-expanded={open}
			aria-haspopup="dialog"
			aria-label={$t('admin.contacts.privateSectionLabel')}
			title={$t('admin.contacts.privateSectionLabel')}
			data-testid="graduate-private-contacts-trigger-btn"
		>
			<span class="priv-social-icon">
				<Phone size={18} aria-hidden="true" />
			</span>
		</button>

		{#if open && contact}
			<div
				class="priv-contacts"
				class:priv-contacts--admin={tone === 'admin'}
				class:priv-contacts--above={pos.above}
				role="dialog"
				aria-label={$t('admin.contacts.privateSectionLabel')}
				data-testid="graduate-private-contacts-section"
				style="left: {pos.left}px; top: {pos.top}px; min-width: {pos.minWidth}px; max-width: {pos.maxWidth}px; max-height: {pos.maxHeight}px;"
			>
				<div class="priv-contacts__head">
					<span class="priv-contacts__badge">
						<Lock size={12} aria-hidden="true" />
						<span>{$t('admin.contacts.privateBadge')}</span>
					</span>
					<button
						type="button"
						class="priv-contacts__hide"
						onclick={() => privateContactsVisibility.setVisible(false)}
						title={$t('admin.contacts.hideOnPages')}
						aria-label={$t('admin.contacts.hideOnPages')}
						data-testid="graduate-private-contacts-hide-btn"
					>
						<EyeOff size={13} aria-hidden="true" />
					</button>
				</div>

				<ContactActionChips
					phones={contact.phones}
					telegrams={contact.telegrams}
					hiddenTelegramPhones={contact.hiddenTelegramPhones}
					{tone}
					layout="column"
					testIdPrefix="graduate-private-contact"
				/>

				{#if contact.note}
					<p class="priv-contacts__note">{contact.note}</p>
				{/if}
			</div>
		{/if}
	</div>
{/snippet}

{#if graduateContactsService.canView && privateContactsVisibility.visible && contact && hasAny}
	{#if asListItem}
		<li class="priv-social-item">
			{@render triggerAndTooltip()}
		</li>
	{:else}
		<div class="priv-socials-solo" class:priv-socials-solo--start={align === 'start'}>
			{@render triggerAndTooltip()}
		</div>
	{/if}
{/if}

<style>
	.priv-socials-solo {
		display: flex;
		justify-content: center;
		margin: 0.2rem 0 0.8rem;
	}
	.priv-socials-solo--start {
		justify-content: flex-start;
		margin: 0.35rem 0;
	}
	.priv-social-item {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.priv-anchor {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.priv-social-trigger {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--galaxy-text);
		cursor: pointer;
		transition:
			transform 0.2s ease,
			filter 0.2s ease;
	}
	.priv-social-trigger:hover,
	.priv-social-trigger.is-open {
		transform: scale(1.14);
		filter: drop-shadow(0 0 10px color-mix(in srgb, var(--galaxy-accent) 60%, transparent));
	}
	.priv-social-icon {
		display: inline-grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: 9999px;
		border: 1px solid color-mix(in srgb, var(--galaxy-accent) 55%, transparent);
		background: color-mix(in srgb, var(--galaxy-accent) 16%, var(--galaxy-card-bg));
		color: var(--galaxy-accent);
	}
	.priv-contacts {
		position: fixed;
		z-index: 60;
		overflow-y: auto;
		padding: 0.6rem 0.75rem;
		border-radius: 0.85rem;
		border: 1px solid color-mix(in srgb, var(--galaxy-accent) 50%, transparent);
		background: var(--galaxy-card-bg);
		box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}
	.priv-contacts--above {
		transform: translateY(-100%);
	}
	.priv-contacts__head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
	.priv-contacts__badge {
		display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.7rem;
		font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; color: var(--galaxy-accent);
	}
	.priv-contacts__hide {
		display: inline-grid; place-items: center; padding: 0.2rem; border: none; border-radius: 0.4rem;
		background: transparent; color: var(--galaxy-muted); cursor: pointer;
	}
	.priv-contacts__hide:hover { color: var(--galaxy-text); background: color-mix(in srgb, var(--galaxy-accent) 15%, transparent); }
	.priv-contacts__note { margin: 0; font-size: 0.75rem; line-height: 1.35; color: var(--galaxy-muted); text-align: left; }
	.priv-social-trigger--admin { color: var(--text-main); }
	.priv-social-trigger--admin:hover,
	.priv-social-trigger--admin.is-open { filter: drop-shadow(0 0 8px color-mix(in srgb, var(--accent-primary) 40%, transparent)); }
	.priv-social-trigger--admin .priv-social-icon {
		border-color: color-mix(in srgb, var(--accent-primary) 55%, var(--border-main));
		background: color-mix(in srgb, var(--accent-primary) 14%, var(--bg-card));
		color: var(--accent-text);
	}
	.priv-contacts--admin {
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card);
		box-shadow: 0 12px 32px rgb(0 0 0 / 0.25);
	}
	.priv-contacts--admin .priv-contacts__badge { color: var(--accent-text); }
	.priv-contacts--admin .priv-contacts__hide { color: var(--text-muted); }
	.priv-contacts--admin .priv-contacts__hide:hover { color: var(--text-main); background: color-mix(in srgb, var(--accent-primary) 12%, transparent); }
	.priv-contacts--admin .priv-contacts__note { color: var(--text-muted); }
</style>
