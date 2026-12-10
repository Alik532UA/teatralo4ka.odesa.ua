<script lang="ts">
	import { staticAsset } from '#lib/utils/asset';
	import { UART_VIVCEKKI_TICKETS } from '#lib/data/uartVivcekkiA1';
	import { Calendar, Camera, Clock, MapPin, Ticket } from '@lucide/svelte';

	interface Props {
		isEn?: boolean;
		themeId?: string;
		accentHex?: string;
		accentSoft?: string;
		accentBorder?: string;
		schoolLogoVariant?: 'crest' | 'logo2026';
		ticketNumber?: number | null;
		showBonus?: boolean;
		onToggleLogo?: () => void;
	}

	let {
		isEn = false,
		themeId = 'warm-cream',
		accentHex = '#8b1e24',
		accentSoft = 'rgba(139, 30, 36, 0.12)',
		accentBorder = 'rgba(139, 30, 36, 0.35)',
		schoolLogoVariant = 'crest',
		ticketNumber = null,
		showBonus = true,
		onToggleLogo
	}: Props = $props();

	const data = UART_VIVCEKKI_TICKETS;
	const isLight = $derived(themeId === 'uart-light');
	const isDark = $derived(themeId === 'uart-dark');

	const schoolLogoSrc = $derived(
		schoolLogoVariant === 'logo2026'
			? '/logo/svg/t4_logo_2026.svg'
			: isDark
				? '/brand/big-emblem/svg/big-emblem-2025-color-white-text.svg'
				: '/brand/big-emblem/svg/big-emblem-2025-color-color-hands-text.svg'
	);
	const proLogoSrc = $derived(
		isDark
			? '/brand/theatre-projects/pro-teatr-logo-transparent-dark.webp'
			: '/brand/theatre-projects/pro-teatr-logo-transparent-light.webp'
	);
	const uartLogoSrc = $derived(
		isDark
			? '/brand/theatre-projects/uart-logo-transparent-dark.webp'
			: '/brand/theatre-projects/uart-logo-transparent-light.webp'
	);
</script>

<div
	class="ticket-card"
	class:ticket-card--light={isLight}
	class:ticket-card--dark={isDark}
	style="--accent-main: {accentHex}; --accent-soft: {accentSoft}; --accent-border: {accentBorder};"
	data-testid="uart-vivcekki-ticket-item"
>
	<img
		src={staticAsset(data.bgImage)}
		alt=""
		class="ticket-bg"
		width="2986"
		height="1280"
		loading="eager"
		decoding="async"
	/>
	<div class="ticket-scrim" aria-hidden="true"></div>
	<div class="ticket-inner-border" aria-hidden="true"></div>

	<!-- Логотипи у чистому відкритому небі між Сантою та правою гілкою -->
	<div class="ticket-logos-pill">
		<button
			type="button"
			class="logo-switch-btn"
			class:logo-switch-btn--pill={isDark && schoolLogoVariant === 'logo2026'}
			onclick={onToggleLogo}
			disabled={!onToggleLogo}
			title={isEn ? 'Switch school logo' : 'Змінити логотип школи'}
			aria-label={isEn ? 'Switch school logo' : 'Змінити логотип школи'}
			data-testid="vivcekki-ticket-logo-toggle-btn"
		>
			<img
				src={staticAsset(schoolLogoSrc)}
				alt={isEn ? 'Odesa Theatre School' : 'Одеська театральна школа'}
				class="p-logo"
				width="1905"
				height="1105"
				loading="eager"
				decoding="async"
			/>
		</button>

		<img
			src={staticAsset(proLogoSrc)}
			alt={isEn ? 'NGO PRO.THEATRE' : 'ГО «PRO.ТЕАТР»'}
			class="p-logo p-logo--pro"
			width="1988"
			height="220"
			loading="eager"
			decoding="async"
		/>

		<img
			src={staticAsset(uartLogoSrc)}
			alt={isEn ? 'Educational Theatre UArt' : 'Навчальний театр «UArt»'}
			class="p-logo"
			width="1200"
			height="974"
			loading="eager"
			decoding="async"
		/>
	</div>

	<div class="ticket-content">
		<div class="ticket-title-group">
			<div class="eyebrow-row">
				<span class="ticket-badge">
					<Ticket size={13} class="ticket-badge-icon" aria-hidden="true" />
					<span>
						{isEn ? data.ticketLabelEn : data.ticketLabelUk}{ticketNumber !== null ? ` № ${ticketNumber}` : ''}
					</span>
				</span>
				<span class="ticket-invite">{isEn ? data.inviteEn : data.inviteUk}</span>
			</div>

			<h2 class="ticket-title">«{isEn ? data.titleEn : data.titleUk}»</h2>

			<div class="ticket-pills">
				<span class="pill-solid">
					<span>{isEn ? data.subtitleEn : data.subtitleUk}</span>
				</span>
			</div>
		</div>

		<footer class="ticket-footer">
			<div class="datetime-pill">
				<div class="dt-date">
					<Calendar size={14} class="dt-icon" aria-hidden="true" />
					<span class="date-strong">{isEn ? data.dateEn : data.dateUk}</span>
					<span class="day-dot" aria-hidden="true">·</span>
					<span class="day-muted">{isEn ? data.dayEn : data.dayUk}</span>
				</div>
				<div class="dt-time">
					<Clock size={14} class="dt-time-icon" aria-hidden="true" />
					<span>{data.time}</span>
				</div>
			</div>

			<div class="meta-lines">
				<p class="venue-row">
					<MapPin size={13} class="meta-icon" aria-hidden="true" />
					<span>{isEn ? data.venueEn : data.venueUk} · <strong>{isEn ? data.hallEn : data.hallUk}</strong></span>
				</p>
				{#if showBonus}
					<p class="bonus-row" data-testid="vivcekki-ticket-bonus-row">
						<Camera size={13} class="meta-icon" aria-hidden="true" />
						<span>{isEn ? data.bonusEn : data.bonusUk}</span>
					</p>
				{/if}
			</div>
		</footer>
	</div>
</div>

<style>
	.ticket-card {
		--accent-main: #8b1e24;
		--accent-soft: rgba(139, 30, 36, 0.12);
		--accent-border: rgba(139, 30, 36, 0.35);
		--accent-ink: var(--accent-main);
		--ink-dark: #221712;
		--ink-muted: #4a372c;
		--surface-box: rgba(255, 250, 242, 0.94);
		position: relative; width: 100%; height: 100%; overflow: hidden; background: #f9efe2; color: var(--ink-dark);
		font-family: 'e-Ukraine', var(--font-body), sans-serif; box-sizing: border-box;
		-webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
	}
	.ticket-card--light { background: #ffffff; }
	.ticket-card--dark { --accent-ink: #fcd34d; --ink-dark: #fff8eb; --ink-muted: #e7d9c6; --surface-box: rgba(23, 17, 24, 0.92); background: #171118; }
	.ticket-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 46%; z-index: 0; pointer-events: none; }
	.ticket-card--light .ticket-bg { opacity: 0.3; }
	.ticket-card--dark .ticket-bg { opacity: 0.9; }

	/* Скрім прикриває лише нижню-ліву текстову зону: маска комедії вгорі ліворуч і Санта у небі лишаються чіткими */
	.ticket-scrim {
		position: absolute; inset: 0; z-index: 1; pointer-events: none;
		background: radial-gradient(ellipse 58% 82% at 24% 72%, rgba(255, 249, 240, 0.94) 0%, rgba(255, 249, 240, 0.84) 50%, rgba(255, 249, 240, 0) 88%);
	}
	.ticket-card--light .ticket-scrim {
		background: radial-gradient(ellipse 62% 85% at 24% 70%, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0.86) 52%, rgba(255, 255, 255, 0) 90%);
	}
	.ticket-card--dark .ticket-scrim {
		background: radial-gradient(ellipse 58% 82% at 24% 72%, rgba(23, 17, 24, 0.93) 0%, rgba(23, 17, 24, 0.82) 50%, rgba(23, 17, 24, 0) 88%);
	}

	.ticket-inner-border { position: absolute; inset: 0.72cqi; border: 0.14cqi solid var(--accent-border); border-radius: 1cqi; z-index: 2; pointer-events: none; }

	.ticket-logos-pill {
		position: absolute; top: 1.55cqi; left: 36.2cqi; z-index: 3;
		display: inline-flex; align-items: center; gap: 1.3cqi; height: 3.7cqi;
		padding: 0.35cqi 1.15cqi; border-radius: 999px;
		background: var(--surface-box); backdrop-filter: blur(6px);
		border: 0.12cqi solid var(--accent-border);
		box-shadow: 0 2px 10px rgba(34, 23, 18, 0.08); box-sizing: border-box;
	}
	.logo-switch-btn { background: none; border: none; padding: 0; height: 100%; cursor: pointer; display: flex; align-items: center; }
	.logo-switch-btn--pill { background: rgba(255, 250, 242, 0.95); border-radius: 0.45cqi; padding: 0.15cqi 0.4cqi; box-sizing: border-box; }
	.p-logo { height: 100%; width: auto; object-fit: contain; }
	.p-logo--pro { max-width: 12.5cqi; height: 64%; filter: contrast(1.45); }

	.ticket-content {
		position: relative; z-index: 2; width: 52.5cqi; height: 100%;
		padding: 10.6cqi 1cqi 1.9cqi 2.35cqi;
		display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box;
	}
	.ticket-title-group { display: flex; flex-direction: column; gap: 0.48cqi; }
	.eyebrow-row { display: flex; align-items: center; gap: 0.7cqi; flex-wrap: wrap; }
	.ticket-badge {
		display: inline-flex; align-items: center; gap: 0.38cqi; padding: 0.24cqi 0.72cqi; border-radius: 999px;
		background: var(--accent-soft); border: 0.12cqi solid var(--accent-border); color: var(--accent-ink);
		font-size: 1.05cqi; font-weight: 900; letter-spacing: 0.07em; white-space: nowrap; flex-shrink: 0;
	}
	.ticket-badge :global(.ticket-badge-icon) { width: 1.15cqi; height: 1.15cqi; }
	.ticket-invite { font-size: 1.32cqi; font-weight: 800; color: var(--accent-ink); line-height: 1.2; }
	.ticket-title { margin: 0; font-size: 3.45cqi; font-weight: 900; line-height: 1.04; letter-spacing: -0.02em; color: var(--accent-ink); white-space: nowrap; }
	.ticket-pills { display: flex; align-items: center; margin-top: 0.1cqi; }
	.pill-solid { display: inline-flex; align-items: center; padding: 0.3cqi 0.95cqi; border-radius: 999px; font-size: 1.18cqi; font-weight: 800; line-height: 1.15; white-space: nowrap; background: var(--accent-main); color: #ffffff; }

	.ticket-footer { display: flex; flex-direction: column; gap: 0.65cqi; }
	.datetime-pill {
		display: inline-flex; align-items: stretch; width: fit-content; max-width: 100%;
		border-radius: 0.85cqi; overflow: hidden;
		border: 0.16cqi solid var(--accent-main); background: var(--surface-box);
		box-shadow: 0 4px 14px rgba(34, 23, 18, 0.1);
	}
	.dt-date { display: inline-flex; align-items: center; gap: 0.5cqi; padding: 0.48cqi 0.95cqi; }
	.dt-date :global(.dt-icon) { width: 1.45cqi; height: 1.45cqi; color: var(--accent-ink); flex-shrink: 0; }
	.date-strong { font-size: 1.72cqi; font-weight: 900; color: var(--ink-dark); white-space: nowrap; letter-spacing: -0.01em; }
	.day-dot { font-size: 1.4cqi; font-weight: 800; color: var(--accent-ink); opacity: 0.65; }
	.day-muted { font-size: 1.28cqi; font-weight: 700; color: var(--ink-muted); white-space: nowrap; }
	.dt-time {
		display: inline-flex; align-items: center; gap: 0.42cqi; padding: 0.48cqi 1.05cqi;
		background: var(--accent-main); color: #ffffff;
		font-size: 1.78cqi; font-weight: 900; letter-spacing: 0.03em; line-height: 1.1; white-space: nowrap;
	}
	.dt-time :global(.dt-time-icon) { width: 1.38cqi; height: 1.38cqi; flex-shrink: 0; }

	.meta-lines { display: flex; flex-direction: column; gap: 0.25cqi; }
	.venue-row, .bonus-row { margin: 0; display: flex; align-items: center; gap: 0.48cqi; font-size: 1.24cqi; font-weight: 700; line-height: 1.22; color: var(--ink-dark); }
	.bonus-row { font-size: 1.15cqi; color: var(--ink-muted); }
	.venue-row :global(.meta-icon), .bonus-row :global(.meta-icon) { width: 1.28cqi; height: 1.28cqi; color: var(--accent-ink); flex-shrink: 0; }
</style>
