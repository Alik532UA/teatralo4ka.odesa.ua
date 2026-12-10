<script lang="ts">
	import { Check, Printer, Scissors, Hash, Camera } from '@lucide/svelte';
	import { UART_VIVCEKKI_TICKETS, VIVCEKKI_ACCENTS, type VivcekkiAccent } from '#lib/data/uartVivcekkiA1';
	import UartVivcekkiTicketCard from './UartVivcekkiTicketCard.svelte';

	interface Props {
		isEn?: boolean;
		themeId?: string;
	}

	let { isEn = false, themeId = 'warm-cream' }: Props = $props();

	let activeAccent = $state<VivcekkiAccent['id']>('burgundy');
	const accentObj = $derived(VIVCEKKI_ACCENTS.find((a) => a.id === activeAccent) ?? VIVCEKKI_ACCENTS[0]);

	let schoolLogoVariant = $state<'crest' | 'logo2026'>('crest');
	let showCutLines = $state(true);
	let showNumbers = $state(false);
	let showBonus = $state(true);

	function toggleSchoolLogo() {
		schoolLogoVariant = schoolLogoVariant === 'crest' ? 'logo2026' : 'crest';
	}

	const isLight = $derived(themeId === 'uart-light');
	const isDark = $derived(themeId === 'uart-dark');
	const slots = Array.from({ length: UART_VIVCEKKI_TICKETS.ticketCount }, (_, i) => i + 1);
</script>

<div class="tickets-container" data-testid="uart-vivcekki-tickets-container">
	<div class="tickets-toolbar" data-testid="uart-vivcekki-tickets-toolbar">
		<div class="toolbar-cluster">
			<span class="toolbar-cluster-label">{isEn ? 'Accent:' : 'Акцент:'}</span>
			<div class="swatch-group" role="tablist" aria-label={isEn ? 'Accent color' : 'Колір акценту'}>
				{#each VIVCEKKI_ACCENTS as acc (acc.id)}
					<button
						type="button"
						role="tab"
						aria-selected={activeAccent === acc.id}
						class="swatch-btn"
						class:swatch-btn--active={activeAccent === acc.id}
						style="background-color: {acc.hex};"
						onclick={() => (activeAccent = acc.id)}
						title={isEn ? acc.en : acc.uk}
						aria-label={isEn ? acc.en : acc.uk}
						data-testid="vivcekki-tickets-{acc.id}-btn"
					>
						{#if activeAccent === acc.id}
							<Check size={14} color="#ffffff" strokeWidth={3} aria-hidden="true" />
						{/if}
					</button>
				{/each}
			</div>
		</div>

		<div class="toolbar-side">
			<div class="toggle-wrap">
				<span class="toggle-label">{isEn ? 'Logo:' : 'Лого:'}</span>
				<div class="btn-group">
					<button
						type="button"
						class="opt-btn"
						class:opt-btn--active={schoolLogoVariant === 'crest'}
						onclick={() => (schoolLogoVariant = 'crest')}
						data-testid="vivcekki-tickets-logo-crest-btn"
					>
						{isEn ? 'Crest' : 'Герб'}
					</button>
					<button
						type="button"
						class="opt-btn"
						class:opt-btn--active={schoolLogoVariant === 'logo2026'}
						onclick={() => (schoolLogoVariant = 'logo2026')}
						data-testid="vivcekki-tickets-logo-2026-btn"
					>
						2026
					</button>
				</div>
			</div>

			<button
				type="button"
				class="chip-toggle"
				class:chip-toggle--active={showCutLines}
				aria-pressed={showCutLines}
				onclick={() => (showCutLines = !showCutLines)}
				data-testid="vivcekki-tickets-cut-lines-btn"
			>
				<Scissors size={13} aria-hidden="true" />
				<span>{isEn ? 'Cut lines' : 'Лінії розрізу'}</span>
			</button>

			<button
				type="button"
				class="chip-toggle"
				class:chip-toggle--active={showNumbers}
				aria-pressed={showNumbers}
				onclick={() => (showNumbers = !showNumbers)}
				data-testid="vivcekki-tickets-numbers-btn"
			>
				<Hash size={13} aria-hidden="true" />
				<span>{isEn ? 'Numbers 1–4' : 'Номери 1–4'}</span>
			</button>

			<button
				type="button"
				class="chip-toggle"
				class:chip-toggle--active={showBonus}
				aria-pressed={showBonus}
				onclick={() => (showBonus = !showBonus)}
				data-testid="vivcekki-tickets-bonus-btn"
			>
				<Camera size={13} aria-hidden="true" />
				<span>{isEn ? 'Santa photo' : 'Фото із Сантою'}</span>
			</button>

			<div class="sheet-badge-hint">
				<Printer size={13} aria-hidden="true" />
				<span>{isEn ? 'A4 (210 × 297 mm) · 4 tickets' : 'A4 (210 × 297 мм) · 4 квитки'}</span>
			</div>
		</div>
	</div>

	<div class="tickets-frame" class:tickets-frame--dark={isDark}>
		<article
			class="tickets-a4-sheet"
			class:tickets-a4-sheet--light={isLight}
			class:tickets-a4-sheet--dark={isDark}
			data-testid="uart-vivcekki-tickets-card"
			aria-label={isEn ? '4 horizontal tickets on A4: Vivcekki & Kozuletti' : '4 горизонтальні квитки на A4: Вівцеккі та Козулетті'}
		>
			<div class="tickets-grid">
				{#each slots as slotNum (slotNum)}
					<div class="ticket-slot" class:ticket-slot--cut-lines={showCutLines}>
						<UartVivcekkiTicketCard
							{isEn}
							{themeId}
							accentHex={accentObj.hex}
							accentSoft={accentObj.soft}
							accentBorder={accentObj.border}
							{schoolLogoVariant}
							ticketNumber={showNumbers ? slotNum : null}
							{showBonus}
							onToggleLogo={toggleSchoolLogo}
						/>
					</div>
				{/each}
			</div>
		</article>
	</div>
</div>

<style>
	.tickets-container { display: flex; flex-direction: column; align-items: center; gap: 16px; width: 100%; }
	.tickets-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; width: 100%; max-width: 960px; background: var(--bg-card); border: 1px solid var(--color-border); border-radius: 14px; padding: 8px 14px; box-sizing: border-box; }
	.toolbar-cluster, .toolbar-side, .toggle-wrap { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
	.toolbar-cluster-label, .toggle-label { font-size: 0.76rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); }
	.swatch-group { display: inline-flex; align-items: center; gap: 6px; }
	.swatch-btn { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--color-border); cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0; transition: transform 0.12s ease, border-color 0.15s ease, box-shadow 0.15s ease; box-sizing: border-box; }
	.swatch-btn:hover { transform: scale(1.12); border-color: var(--text-title); }
	.swatch-btn--active { border-color: var(--accent-text, #00b5ec); box-shadow: 0 0 0 2px var(--bg-card), 0 0 0 4px var(--accent-text, #00b5ec); transform: scale(1.08); }
	.btn-group { display: inline-flex; background: var(--bg-surface); border: 1px solid var(--color-border); border-radius: 999px; padding: 2px; }
	.opt-btn { border: none; background: transparent; color: var(--text-muted); font-size: 0.74rem; font-weight: 700; padding: 3px 10px; border-radius: 999px; cursor: pointer; }
	.opt-btn--active { background: var(--bg-card); color: var(--text-title); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12); }
	.chip-toggle { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--bg-surface); color: var(--text-muted); font-size: 0.75rem; font-weight: 700; cursor: pointer; }
	.chip-toggle--active { background: var(--bg-card); color: var(--text-title); border-color: var(--accent-text, #00b5ec); }
	.sheet-badge-hint { display: inline-flex; align-items: center; gap: 5px; font-size: 0.76rem; font-weight: 700; color: var(--text-muted); }
	.tickets-frame { width: 100%; max-width: 960px; border-radius: 14px; overflow: hidden; box-shadow: 0 18px 50px rgba(0, 0, 0, 0.18); border: 1px solid var(--color-border); }
	.tickets-frame--dark { box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55); }
	.tickets-a4-sheet { box-sizing: border-box; width: 100%; aspect-ratio: 210 / 297; background: #fffbeb; padding: 0; margin: 0; container-type: inline-size; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
	.tickets-a4-sheet--light { background: #ffffff; }
	.tickets-a4-sheet--dark { background: #171118; }
	.tickets-grid { display: grid; grid-template-columns: 1fr; grid-template-rows: repeat(4, minmax(0, 1fr)); width: 100%; height: 100%; box-sizing: border-box; gap: 0; }
	.ticket-slot { position: relative; width: 100%; height: 100%; overflow: hidden; box-sizing: border-box; container-type: inline-size; }
	.ticket-slot--cut-lines:not(:last-child) { border-bottom: 1.5px dashed rgba(107, 114, 128, 0.7); }

	@media print {
		.tickets-toolbar { display: none !important; }
		.tickets-container { width: 210mm !important; height: 297mm !important; margin: 0 !important; padding: 0 !important; gap: 0 !important; display: block !important; }
		.tickets-frame { width: 210mm !important; height: 297mm !important; max-width: none !important; border: none !important; border-radius: 0 !important; box-shadow: none !important; margin: 0 !important; padding: 0 !important; }
		.tickets-a4-sheet { width: 210mm !important; height: 297mm !important; max-width: none !important; aspect-ratio: 210 / 297 !important; margin: 0 !important; padding: 0 !important; page-break-inside: avoid !important; break-inside: avoid !important; }
		.ticket-slot--cut-lines:not(:last-child) { border-bottom: 0.25mm dashed rgba(107, 114, 128, 0.75) !important; }
	}
</style>
