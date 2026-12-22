<script lang="ts">
	import {
		Bell, CandyCane, Clapperboard, Drama, Drum, Gift, Guitar, MicVocal, Music, Orbit,
		Palette, Piano, Rocket, Snowflake, Sparkles, Star, Theater, Ticket, TreePine, WandSparkles
	} from '@lucide/svelte';

	interface Props {
		isEn?: boolean;
	}

	let { isEn = false }: Props = $props();

	/* Театр, музика, Новий рік і космос упереміш: так сусідні значки не з однієї теми. */
	const ICONS = [
		Drama, Snowflake, Guitar, Star, Ticket, TreePine, Piano, Rocket, Palette, Gift,
		Theater, Bell, Music, Orbit, Clapperboard, CandyCane, Drum, Sparkles, MicVocal, WandSparkles
	] as const;
	const SIZES = [4.6, 3, 3.8, 2.6, 4.1];
	const TURNS = [-16, 8, -6, 14, 0, -10, 18];
	const TONES = ['#93c5fd', '#3b82f6', '#60a5fa'];
	const COLS = 16;
	const ROWS = 23;
	/** Залишок, додатний і для стовпця «-1» за лівим краєм. */
	const at = <T,>(list: readonly T[], n: number): T => list[((n % list.length) + list.length) % list.length];

	/*
	 * Один суцільний візерунок на весь аркуш, без рамок і проміжків: розріз у
	 * будь-якому місці виглядає однаково, тож зсув при двосторонньому друці
	 * неважливий. Непарні рядки зсунуті на пів кроку й заходять за краї.
	 * Рахується, а не береться випадковим: prerender і браузер мусять збігтися.
	 */
	const PATTERN = Array.from({ length: ROWS }, (_, row) =>
		Array.from({ length: row % 2 ? COLS + 1 : COLS }, (_, col) => ({
			key: `${row}-${col}`,
			icon: at(ICONS, row * 7 + col * 3),
			size: at(SIZES, row * 2 + col * 3),
			turn: at(TURNS, row * 3 + col),
			tone: at(TONES, row + col * 2),
			x: ((col + (row % 2 ? 0 : 0.5)) / COLS) * 100,
			y: ((row + 0.5) / ROWS) * 100
		}))
	).flat();
</script>

<article
	class="nyb"
	aria-label={isEn ? 'Back side of the cards' : 'Зворотна сторона листівок'}
	data-testid="newyear-planet-back-card"
>
	{#each PATTERN as item (item.key)}
		<span
			class="nyb__icon"
			style="left:{item.x}%;top:{item.y}%;width:{item.size}cqi;height:{item.size}cqi;color:{item.tone};rotate:{item.turn}deg"
			aria-hidden="true"
		>
			<item.icon size="100%" strokeWidth={1.6} />
		</span>
	{/each}
</article>

<style>
	.nyb {
		position: relative;
		overflow: hidden;
		width: 100%;
		max-width: 794px;
		aspect-ratio: 210 / 297;
		container-type: inline-size;
		background: #ffffff;
		box-shadow: 0 18px 50px rgba(0, 0, 0, 0.18);
		-webkit-print-color-adjust: exact;
		print-color-adjust: exact;
	}
	.nyb__icon { position: absolute; display: block; line-height: 0; translate: -50% -50%; }

	@media print {
		.nyb { width: 210mm !important; height: 297mm !important; max-width: none !important; margin: 0 !important; box-shadow: none !important; page-break-inside: avoid !important; break-inside: avoid !important; }
	}
</style>
