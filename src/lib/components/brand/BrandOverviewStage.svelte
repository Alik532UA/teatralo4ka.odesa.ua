<script lang="ts">
	import { staticAsset } from '#lib/utils/asset';
	import {
		AVATAR_ASSETS,
		BIG_EMBLEM_VARIANTS,
		EMBLEM_VARIANTS,
		MINI_ICONS,
		PRO_TEATR_ASSETS,
		SEPARATE_ELEMENTS,
		UART_THEATRE_ASSETS
	} from '#lib/data/brandAssets';
	import { BRAND_AI_REMAKES } from '#lib/data/brandAiRemakes';
	import { BRAND_COLORS, BRAND_FONT_WEIGHTS } from '#lib/data/brandStyle';
	import type { BrandSectionId } from '#lib/data/brandSections';

	interface Props {
		id: BrandSectionId;
	}

	let { id }: Props = $props();

	/**
	 * Картинка в плитці. `tone` — тло під сам малюнок: білі знаки на світлому
	 * не видно, темні на темному теж, тож воно не залежить від теми сайту.
	 */
	interface Shot {
		src: string;
		tone: 'light' | 'dark';
	}

	/** Бере зображення з реєстру за id і в заданому порядку. */
	function pick(
		list: { id: string; previewUrl: string }[],
		ids: string[],
		dark: string[] = []
	): Shot[] {
		// Зниклий id валить prerender, а не лишає в плитці мовчазну дірку.
		return ids.map((id) => {
			const found = list.find((item) => item.id === id);
			if (!found) throw new Error(`Брендбук: немає зображення «${id}»`);
			return { src: found.previewUrl, tone: dark.includes(id) ? 'dark' : 'light' };
		});
	}

	const AI_SHOWCASE = [
		'baroque',
		'cubism-2',
		'pop-art',
		'art-deco-1',
		'romanesque-stone',
		'minimalism-dark'
	];

	const shots: Partial<Record<BrandSectionId, Shot[]>> = {
		crest: pick(
			EMBLEM_VARIANTS,
			['emblem-color', 'emblem-white', 'emblem-transparent', 'emblem-transparent-white'],
			['emblem-transparent-white']
		),
		'crest-in-hands': pick(
			BIG_EMBLEM_VARIANTS,
			['2025-color-color-yellowbg', '2022-color-color-nobg', '2025-white-white-nobg'],
			['2025-white-white-nobg']
		),
		elements: pick(SEPARATE_ELEMENTS, [
			'mask-happy-color',
			'mask-sad-color',
			'hands-yellow',
			'bg-yellow'
		]),
		avatars: pick(AVATAR_ASSETS, ['avatar-square', 'avatar-round']),
		'uart-theatre': pick(
			UART_THEATRE_ASSETS,
			['uart-logo-light', 'uart-logo-dark'],
			['uart-logo-dark']
		),
		'pro-teatr': pick(
			PRO_TEATR_ASSETS,
			['pro-teatr-logo-transparent-light', 'pro-teatr-logo-transparent-dark'],
			['pro-teatr-logo-transparent-dark']
		),
		particles: MINI_ICONS.slice(0, 6).map((icon) => ({ src: icon.svgFile, tone: 'light' })),
		'ai-styles': pick(
			BRAND_AI_REMAKES.map((item) => ({ id: item.slug, previewUrl: item.src })),
			AI_SHOWCASE
		)
	};
</script>

<span class="stage stage--{id}" aria-hidden="true">
	{#if id === 'colors'}
		{#each BRAND_COLORS as color (color.hex)}
			<span class="color-bar" style:background={color.hex} style:color={color.textColor}>
				<span class="color-code">{color.hex}</span>
			</span>
		{/each}
	{:else if id === 'typography'}
		{#each BRAND_FONT_WEIGHTS as font (font.weight)}
			<span class="type-row" style:font-weight={font.weight}>
				<span class="type-sample">Аа</span>
				<span class="type-name">{font.name.split(' ')[0]}</span>
			</span>
		{/each}
	{:else}
		{#each shots[id] ?? [] as shot (shot.src)}
			<span class="shot" class:shot--dark={shot.tone === 'dark'}>
				<img
					src={staticAsset(shot.src)}
					alt=""
					width="80"
					height="56"
					loading="lazy"
					decoding="async"
				/>
			</span>
		{/each}
	{/if}
</span>

<style>
	.stage {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-auto-rows: minmax(0, 1fr);
		gap: 2px;
		height: 120px;
		border-radius: 9px;
		overflow: hidden;
	}

	.shot {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		min-height: 0;
		padding: 0.25rem;
		background: #f2f4f7;
	}

	.shot--dark {
		background: #22272e;
	}

	.shot img {
		width: 100%;
		height: 100%;
		min-height: 0;
		object-fit: contain;
	}

	.stage--crest-in-hands .shot:first-child {
		grid-column: 1 / -1;
	}

	.stage--pro-teatr {
		grid-template-columns: minmax(0, 1fr);
	}

	.stage--particles,
	.stage--ai-styles {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}

	.stage--ai-styles .shot {
		padding: 0;
	}

	.stage--ai-styles .shot img {
		object-fit: cover;
	}

	.stage--colors {
		display: flex;
		gap: 0;
	}

	.color-bar {
		flex: 1;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		min-width: 0;
		padding-bottom: 0.4rem;
	}

	.color-code {
		writing-mode: vertical-rl;
		transform: rotate(180deg);
		font-size: 0.68rem;
		font-weight: 700;
		text-transform: uppercase;
	}

	.stage--typography {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.15rem;
		padding: 0 0.75rem;
		background: #f2f4f7;
		color: #1d1d1d;
		font-family: 'e-Ukraine', sans-serif;
	}

	.type-row {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
		white-space: nowrap;
	}

	.type-sample {
		font-size: 1.4rem;
	}

	.type-name {
		font-size: 0.82rem;
	}

	/* Контейнер — блок огляду (`BrandOverview`). */
	@container (max-width: 520px) {
		.stage {
			height: 88px;
		}

		.color-code {
			font-size: 0.6rem;
		}

		.type-sample {
			font-size: 1.1rem;
		}
	}
</style>
