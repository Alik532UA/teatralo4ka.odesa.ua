<script lang="ts">
	import { staticAsset } from '#lib/utils/asset';
	import { UART_VIVCEKKI_NIGHT_A1 } from '#lib/data/uartVivcekkiA1';
	import { Calendar, Printer } from '@lucide/svelte';

	interface Props {
		isEn?: boolean;
		themeId?: string;
	}

	let { isEn = false, themeId = 'uart-dark' }: Props = $props();

	const data = UART_VIVCEKKI_NIGHT_A1;
	const isLight = $derived(themeId === 'uart-light');
	const hostParts = $derived.by(() => {
		const idx = data.ticketsHost.lastIndexOf('/');
		return idx === -1
			? [data.ticketsHost, '']
			: [data.ticketsHost.slice(0, idx + 1), data.ticketsHost.slice(idx + 1)];
	});
</script>

<div class="a1-poster-container" data-testid="uart-vivcekki-night-a1-container">
	<div class="a1-toolbar" data-testid="uart-vivcekki-night-a1-toolbar">
		<div class="toolbar-info">
			<Calendar size={14} aria-hidden="true" />
			<span>{isEn ? 'Dec 23–24 · 15:00, 17:00' : '23–24 грудня · 15:00, 17:00'}</span>
		</div>

		<div class="a1-badge-hint">
			<Printer size={13} aria-hidden="true" />
			<span>{isEn ? 'A1 (594 × 841 mm) · 1 page' : 'A1 (594 × 841 мм) · 1 сторона'}</span>
		</div>
	</div>

	<div class="a1-poster-frame" class:a1-poster-frame--dark={!isLight}>
		<article
			class="a1-sheet"
			class:a1-sheet--light={isLight}
			data-testid="uart-vivcekki-night-a1-card"
			aria-label={isEn ? 'A1 Poster: Vivcekki & Kozuletti (Evening)' : 'Афіша A1: Вівцеккі та Козулетті (Вечірня)'}
		>
			<img
				src={staticAsset(data.bgImage)}
				alt={isEn ? 'Vivcekki & Kozuletti New Year performance poster artwork' : 'Ілюстрація афіші вистави «Вівцеккі та Козулетті»'}
				class="bg-art"
				width="2066"
				height="2923"
				loading="eager"
				decoding="async"
			/>

			{#if isLight}
				<div class="light-scrim" aria-hidden="true"></div>
			{/if}

			<div class="sheet-canvas">
				<footer class="bottom-cards-row">
					<div class="schedule-card" data-testid="vivcekki-night-schedule-card">
						{#each data.showtimes as show (show.dateUk)}
							<div class="show-row">
								<span class="show-date">{isEn ? show.dateEn : show.dateUk}</span>
								<div class="show-times">
									{#each show.times as time (time)}
										<span class="show-time-pill">{time}</span>
									{/each}
								</div>
							</div>
						{/each}
					</div>

					<div class="tickets-card" data-testid="vivcekki-night-qr-card">
						<img
							src={staticAsset(data.qrImage)}
							alt={isEn ? 'QR code for tickets on Concert.ua' : 'QR-код на квитки Concert.ua'}
							class="qr-code-img"
							width="1000"
							height="1000"
							loading="eager"
							decoding="async"
						/>
						<div class="tickets-meta">
							<span class="tickets-label">{isEn ? data.ticketsLabelEn : data.ticketsLabelUk}</span>
							<img
								src={staticAsset(data.concertBadgeImage)}
								alt="CONCERT.UA"
								class="concert-badge-img"
								width="300"
								height="88"
								loading="eager"
								decoding="async"
							/>
							<span class="tickets-url">
								{hostParts[0]}<br />{hostParts[1]}
							</span>
						</div>
					</div>
				</footer>
			</div>
		</article>
	</div>
</div>

<style>
	.a1-poster-container { display: flex; flex-direction: column; align-items: center; gap: 16px; width: 100%; }
	.a1-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; width: 100%; max-width: 840px; background: var(--bg-card); border: 1px solid var(--color-border); border-radius: 14px; padding: 8px 14px; box-sizing: border-box; }
	.toolbar-info, .a1-badge-hint { display: inline-flex; align-items: center; gap: 6px; font-size: 0.78rem; font-weight: 700; color: var(--text-muted); }
	.toolbar-info { color: var(--text-title); }
	.a1-poster-frame { width: 100%; max-width: 840px; border-radius: 14px; overflow: hidden; box-shadow: 0 18px 50px rgba(0, 0, 0, 0.25); border: 1px solid var(--color-border); }
	.a1-poster-frame--dark { box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55); }

	.a1-sheet {
		box-sizing: border-box;
		position: relative;
		width: 100%;
		aspect-ratio: 594 / 841;
		background: #171118;
		font-family: 'e-Ukraine', var(--font-body), sans-serif;
		container-type: inline-size;
		overflow: hidden;
		-webkit-print-color-adjust: exact !important;
		print-color-adjust: exact !important;
	}
	.a1-sheet--light { background: #ffffff; }

	.bg-art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center; z-index: 0; pointer-events: none; display: block; }
	.a1-sheet--light .bg-art { opacity: 0.32; }
	.light-scrim { position: absolute; inset: 0; z-index: 1; pointer-events: none; background: rgba(255, 255, 255, 0.18); }

	.sheet-canvas {
		box-sizing: border-box;
		position: relative;
		z-index: 2;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		width: 100%;
		height: 100%;
		padding: 0 2.45cqi 3.85cqi;
	}

	.bottom-cards-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 2.7cqi;
		width: 100%;
		height: 15.5cqi;
	}

	.schedule-card,
	.tickets-card {
		background: linear-gradient(135deg, #fff6d9 0%, #fce2bf 100%);
		border: 0.2cqi solid rgba(180, 118, 48, 0.45);
		border-radius: 1.8cqi;
		box-shadow: 0 8px 24px rgba(18, 8, 4, 0.38);
		box-sizing: border-box;
		min-width: 0;
		height: 100%;
		overflow: hidden;
	}

	.schedule-card {
		padding: 1.25cqi 2.2cqi;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 1.25cqi;
	}

	.show-row { display: flex; align-items: center; justify-content: space-between; gap: 1.2cqi; }
	.show-date { font-size: 2.75cqi; font-weight: 800; color: #1f140e; white-space: nowrap; letter-spacing: -0.01em; }
	.show-times { display: flex; align-items: center; gap: 1.05cqi; }
	.show-time-pill {
		background: linear-gradient(180deg, #990c0e 0%, #7d0507 100%);
		color: #ffffff;
		font-size: 2.55cqi;
		font-weight: 800;
		padding: 0.5cqi 1.4cqi;
		border-radius: 0.78cqi;
		letter-spacing: 0.02em;
		line-height: 1.1;
		box-shadow: 0 2px 6px rgba(90, 5, 6, 0.28);
		white-space: nowrap;
	}

	.tickets-card {
		padding: 0.85cqi 1.45cqi 0.85cqi 0.95cqi;
		display: flex;
		align-items: center;
		gap: 1.4cqi;
	}

	.qr-code-img {
		width: 13.1cqi;
		height: 13.1cqi;
		border-radius: 0.85cqi;
		background: #ffffff;
		padding: 0.35cqi;
		box-sizing: border-box;
		display: block;
		flex-shrink: 0;
	}

	.tickets-meta { display: flex; flex-direction: column; justify-content: center; gap: 0.55cqi; min-width: 0; flex: 1; }
	.tickets-label { font-size: 2.05cqi; font-weight: 900; color: #8f0805; letter-spacing: 0.03em; line-height: 1.05; }
	.concert-badge-img { width: 19cqi; height: 5.57cqi; border-radius: 0.55cqi; display: block; flex-shrink: 0; }
	.tickets-url { font-size: 1.24cqi; font-weight: 700; color: #1f140e; line-height: 1.24; word-break: break-word; }

	@media print {
		.a1-toolbar { display: none !important; }
		.a1-poster-frame { max-width: none !important; border: none !important; border-radius: 0 !important; box-shadow: none !important; }
		.a1-sheet, .a1-sheet * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
		.a1-sheet {
			height: 100% !important;
			max-height: 100dvh !important;
			width: auto !important;
			max-width: 100vw !important;
			aspect-ratio: 594 / 841 !important;
			margin: 0 auto !important;
			page-break-inside: avoid !important;
			break-inside: avoid !important;
		}
	}
</style>
