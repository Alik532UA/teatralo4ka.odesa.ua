<script lang="ts">
	import {
		Bell, CandyCane, Cookie, Gift, Orbit, PartyPopper, Rocket, Scissors,
		Snowflake, Sparkles, Star, TreePine
	} from '@lucide/svelte';
	import { staticAsset } from '#lib/utils/asset';
	import NewYearPlanetBack from './NewYearPlanetBack.svelte';

	interface Props {
		isEn?: boolean;
	}

	let { isEn = false }: Props = $props();

	/** QR веде на анкету учня; перегенерувати: `npx qrcode -t svg` із адресою сторінки. */
	const QR = '/posters/newyear-planet-qr.svg';
	const slots = [1, 2, 3, 4];

	/** Який аркуш показано — той і друкується. */
	let side = $state<'front' | 'back'>('front');

	/**
	 * Новорічні дрібниці по берегах листівки: `x`, `y` — відсотки картки, `size` — cqi
	 * аркуша. Середина лишається порожньою: під написами й QR-кодом іконок немає.
	 */
	const DECOR = [
		{ icon: Snowflake, x: 3, y: 2.5, size: 3.6, turn: 0, tone: 'mid' },
		{ icon: Star, x: 16, y: 1.2, size: 1.8, turn: 12, tone: 'light' },
		{ icon: Sparkles, x: 82, y: 1.4, size: 2.2, turn: 0, tone: 'light' },
		{ icon: TreePine, x: 89, y: 3, size: 3.6, turn: 8, tone: 'deep' },
		{ icon: Gift, x: 2.5, y: 14, size: 2.6, turn: -12, tone: 'deep' },
		{ icon: Bell, x: 92, y: 16, size: 2.4, turn: 14, tone: 'mid' },
		{ icon: Orbit, x: 1.8, y: 32, size: 2.4, turn: -18, tone: 'light' },
		{ icon: Sparkles, x: 93, y: 34, size: 2.2, turn: 20, tone: 'light' },
		{ icon: Star, x: 4, y: 52, size: 4.4, turn: -6, tone: 'mid' },
		{ icon: Rocket, x: 86, y: 54, size: 4.4, turn: 10, tone: 'mid' },
		{ icon: Snowflake, x: 9, y: 66, size: 2.4, turn: 15, tone: 'light' },
		{ icon: CandyCane, x: 87, y: 68, size: 3, turn: -10, tone: 'deep' },
		{ icon: PartyPopper, x: 3, y: 79, size: 3.4, turn: -8, tone: 'deep' },
		{ icon: TreePine, x: 90, y: 80, size: 2.6, turn: -14, tone: 'mid' },
		{ icon: Cookie, x: 5, y: 91, size: 2.8, turn: 10, tone: 'light' },
		{ icon: Gift, x: 88, y: 90, size: 3.4, turn: 0, tone: 'mid' },
		{ icon: Snowflake, x: 13, y: 96, size: 1.8, turn: 0, tone: 'mid' },
		{ icon: Snowflake, x: 80, y: 96, size: 1.9, turn: 30, tone: 'light' }
	] as const;
</script>

<div class="ny" data-testid="newyear-planet-container">
	<div class="ny__sides" role="group" aria-label={isEn ? 'Sheet to print' : 'Аркуш для друку'}>
		<button type="button" class="ny__side" aria-pressed={side === 'front'} onclick={() => (side = 'front')} data-testid="newyear-planet-front-btn">
			{isEn ? 'Sheet 1 · front' : 'Аркуш 1 · лицьовий'}
		</button>
		<button type="button" class="ny__side" aria-pressed={side === 'back'} onclick={() => (side = 'back')} data-testid="newyear-planet-back-btn">
			{isEn ? 'Sheet 2 · back' : 'Аркуш 2 · зворот'}
		</button>
	</div>

	<p class="ny__hint">
		<Scissors size={13} aria-hidden="true" />
		<span>{isEn ? 'A4 portrait · 4 cards A6 · cut along the dashed lines' : 'A4 вертикально · 4 листівки A6 · різати по пунктиру'}</span>
	</p>

	{#if side === 'back'}
		<NewYearPlanetBack {isEn} />
	{:else}
		<article class="ny__sheet" data-testid="newyear-planet-card">
			{#each slots as slot (slot)}
				<section class="ny__card">
					{#each DECOR as item, i (i)}
						<span
							class="ny__decor ny__decor--{item.tone}"
							style="left:{item.x}%;top:{item.y}%;width:{item.size}cqi;height:{item.size}cqi;rotate:{item.turn}deg"
							aria-hidden="true"
						>
							<item.icon size="100%" strokeWidth={1.6} />
						</span>
					{/each}
					<p class="ny__school">{isEn ? 'Odesa Theatre School' : 'Одеська театральна школа'}</p>
					<h2 class="ny__title">{isEn ? 'Happy New Year!' : 'З Новим роком!'}</h2>
					<p class="ny__invite">
						<span>{isEn ? 'You are invited to the' : 'Запрошуємо тебе на'}</span>
						<strong class="ny__planet">{isEn ? 'Creativity Planet' : 'Планету Творчості'}</strong>
					</p>
					<!-- Рядки задано тут, а не шириною картки: на папері вони не мають «плисти». -->
					<p class="ny__about">
						<span>{isEn ? 'Your own page with your roles,' : 'Тут буде твоя сторінка з ролями,'}</span>
						<span>{isEn ? 'and after graduation it moves' : 'а після випуску вона переїде'}</span>
						<span>{isEn ? 'to the Galaxy of Graduates!' : 'в Галактику випускників!'}</span>
					</p>
					<img class="ny__qr" src={staticAsset(QR)} alt={isEn ? 'QR code of the Creativity Planet' : 'QR-код Планети Творчості'} width="260" height="260" />
					<p class="ny__scan">{isEn ? 'Scan with your phone camera' : 'Наведи камеру телефона'}</p>
				</section>
			{/each}
		</article>
	{/if}
</div>

<style>
	.ny { display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%; }
	.ny__hint { display: inline-flex; align-items: center; gap: 6px; margin: 0; font-size: 0.8rem; font-weight: 700; color: var(--text-muted); }
	.ny__sides { display: inline-flex; gap: 2px; padding: 3px; background: var(--bg-surface); border: 1px solid var(--color-border); border-radius: 999px; }
	.ny__side { border: none; background: transparent; color: var(--text-muted); font: inherit; font-size: 0.82rem; font-weight: 700; padding: 6px 14px; border-radius: 999px; cursor: pointer; }
	.ny__side[aria-pressed='true'] { background: var(--bg-card); color: var(--text-title); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18); }
	.ny__sheet {
		display: grid;
		grid-template-columns: 1fr 1fr;
		grid-template-rows: 1fr 1fr;
		width: 100%;
		max-width: 794px;
		aspect-ratio: 210 / 297;
		container-type: inline-size;
		background: #ffffff;
		color: #0b1f4d;
		box-shadow: 0 18px 50px rgba(0, 0, 0, 0.18);
		-webkit-print-color-adjust: exact;
		print-color-adjust: exact;
	}
	.ny__card {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		gap: 0.9cqi;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		padding: 3.2cqi 3.2cqi 2.8cqi;
		box-sizing: border-box;
		text-align: center;
	}
	.ny__card:nth-child(odd) { border-right: 1px dashed #b6c7e6; }
	.ny__card:nth-child(-n + 2) { border-bottom: 1px dashed #b6c7e6; }
	.ny__card p, .ny__title { margin: 0; }
	.ny__card > :not(.ny__decor) { position: relative; z-index: 1; }
	.ny__decor { position: absolute; display: block; line-height: 0; }
	.ny__decor--deep { color: #1e40af; }
	.ny__decor--mid { color: #3b82f6; }
	.ny__decor--light { color: #93c5fd; }
	.ny__school { font-size: 1.6cqi; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #1d4ed8; }
	.ny__title { font-size: 4.2cqi; font-weight: 900; line-height: 1.15; white-space: nowrap; color: #0b1f4d; }
	.ny__invite, .ny__about { display: flex; flex-direction: column; align-items: center; white-space: nowrap; }
	.ny__invite { gap: 0.6cqi; font-size: 2.4cqi; font-weight: 700; }
	.ny__planet { font-size: 3.9cqi; font-weight: 900; line-height: 1.15; color: #1d4ed8; }
	.ny__about { font-size: 2.1cqi; line-height: 1.45; }
	.ny__qr { width: 27cqi; height: 27cqi; background: #ffffff; }
	.ny__scan { font-size: 2.2cqi; font-weight: 800; color: #1d4ed8; }

	@media print {
		.ny__hint, .ny__sides { display: none !important; }
		.ny { display: block !important; width: 210mm !important; height: 297mm !important; margin: 0 !important; }
		.ny__sheet { width: 210mm !important; height: 297mm !important; max-width: none !important; margin: 0 !important; box-shadow: none !important; page-break-inside: avoid !important; break-inside: avoid !important; }
	}
</style>
