<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { staticAsset } from '#lib/utils/asset';
	import QRCode from 'qrcode';
	import { X } from '@lucide/svelte';
	import { locale } from 'svelte-i18n';
		import { ADMIN_CONTACTS } from '#lib/config/contacts';
	import { getQrStrings } from '#lib/data/qrStrings';
	import { buildQrTargetUrl } from '#lib/services/qrUrl';
	import { standMode } from '#lib/services/standMode.svelte';
	import { focusTrap } from '#lib/utils/focusTrap';
	import StandModeSegmented from './StandModeSegmented.svelte';

	/** Тривалість утримання (мс) на QR-коді для відкриття/закриття прихованого меню режиму. */
	const LONG_PRESS_MS = 750;

	const qrStrings = $derived(getQrStrings($locale));

	let qrDataUrl = $state('');
	let showStandMenu = $state(false);
	let holdTimer: ReturnType<typeof setTimeout> | undefined;

	onMount(async () => {
		const targetUrl = buildQrTargetUrl(window.location.href);
		try {
			const svg = await QRCode.toString(targetUrl, {
				type: 'svg',
				margin: 2,
				width: 220,
				color: {
					dark: '#111827',
					light: '#ffffff'
				}
			});
			qrDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
		} catch {
			qrDataUrl = '';
		}
	});

	onDestroy(() => {
		clearHoldTimer();
	});

	function clearHoldTimer() {
		if (holdTimer !== undefined) {
			clearTimeout(holdTimer);
			holdTimer = undefined;
		}
	}

	function handleQrPointerDown() {
		clearHoldTimer();
		holdTimer = setTimeout(() => {
			showStandMenu = !showStandMenu;
			holdTimer = undefined;
		}, LONG_PRESS_MS);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			standMode.closeModal();
		}
	}
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
<div
	class="qr-backdrop"
	role="dialog"
	aria-modal="true"
	aria-labelledby="qr-modal-title"
	data-testid="qr-modal-overlay"
	tabindex="-1"
	onclick={(e) => {
		if (e.target === e.currentTarget) standMode.closeModal();
	}}
	onkeydown={handleKeydown}
	{@attach focusTrap()}
>
	<div class="qr-card" data-testid="qr-modal-card">
		<button
			type="button"
			class="qr-close-btn"
			data-testid="qr-modal-close-btn"
			aria-label={qrStrings.close}
			onclick={() => standMode.closeModal()}
		>
			<X size={20} />
		</button>

		<h2 id="qr-modal-title" class="qr-title">{qrStrings.title}</h2>
		<p class="qr-subtitle">{qrStrings.subtitle}</p>

		<!-- Прихований жест для адміністратора стенда: затискання на QR відкриває/закриває перемикач режиму;
		     для відвідувачів рамка QR не є інтерактивним контролом, тому ролі немає свідомо
		     (адміністративний перемикач також дублюється через ?stand=messengers|adaptive|qr). -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="qr-frame"
			data-testid="qr-code-container"
			onpointerdown={handleQrPointerDown}
			onpointerup={clearHoldTimer}
			onpointerleave={clearHoldTimer}
			onpointercancel={clearHoldTimer}
			oncontextmenu={(e) => e.preventDefault()}
		>
			{#if qrDataUrl}
				<img
					src={qrDataUrl}
					alt={qrStrings.title}
					class="qr-image"
					width="200"
					height="200"
					loading="eager"
					decoding="async"
				/>
			{/if}
		</div>

		{#if showStandMenu}
			<StandModeSegmented {qrStrings} />
		{/if}

		<div class="qr-messengers">
			<span class="qr-messengers-label">{qrStrings.messengersLabel}</span>
			<div class="qr-messengers-row">
				{#each ADMIN_CONTACTS as contact (contact.name)}
					<a
						href={contact.url}
						target="_blank"
						rel="external noopener noreferrer"
						class="qr-social-link"
						aria-label={contact.name}
						data-testid="qr-modal-{contact.name.toLowerCase()}-link"
					>
						<img
							src={staticAsset(`social_media/${contact.icon}`)}
							alt={contact.name}
							width="32"
							height="32"
							loading="eager"
							decoding="async"
						/>
					</a>
				{/each}
			</div>
		</div>
	</div>
</div>
<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
	.qr-backdrop {
		position: fixed;
		inset: 0;
		z-index: 10000;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 20px;
		background: rgba(0, 0, 0, 0.55);
		-webkit-backdrop-filter: blur(8px);
		backdrop-filter: blur(8px);
	}

	.qr-card {
		position: relative;
		width: min(100%, 390px);
		padding: 28px 24px 24px;
		border-radius: 24px;
		background: var(--bg-surface);
		border: var(--hairline-width) solid var(--border-main);
		color: var(--text-main);
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 14px;
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.4);
	}

	.qr-close-btn {
		position: absolute;
		top: 14px;
		right: 14px;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		border: var(--hairline-width) solid var(--border-main);
		background: transparent;
		color: var(--text-main);
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
	}

	.qr-title {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1.35rem;
		font-weight: 700;
		color: var(--text-title);
		padding-inline: 36px;
	}

	.qr-subtitle {
		margin: 0;
		font-size: 0.95rem;
		line-height: 1.45;
		color: var(--text-muted);
	}

	.qr-frame {
		width: 220px;
		height: 220px;
		padding: 10px;
		border-radius: 18px;
		background: #ffffff;
		display: flex;
		align-items: center;
		justify-content: center;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		touch-action: none;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
	}

	.qr-frame .qr-image {
		width: 100%;
		height: 100%;
		display: block;
		pointer-events: none;
	}

	.qr-messengers {
		width: 100%;
		padding-top: 10px;
		border-top: var(--hairline-width) solid var(--border-main);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
	}

	.qr-messengers-label {
		font-size: 0.85rem;
		color: var(--text-muted);
	}

	.qr-messengers-row {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 16px;
	}

	.qr-social-link {
		width: 44px;
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		transition: transform 0.2s ease;
	}

	.qr-social-link:hover {
		transform: scale(1.1);
	}

	.qr-social-link img {
		width: 32px;
		height: 32px;
		object-fit: contain;
	}
</style>
