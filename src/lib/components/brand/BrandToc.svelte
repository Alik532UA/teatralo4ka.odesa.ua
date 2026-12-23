<script lang="ts">
		import { locale } from 'svelte-i18n';
		import { staticAsset } from '#lib/utils/asset';
	import { LayoutGrid } from '@lucide/svelte';
	import { BRAND_OVERVIEW, BRAND_SECTIONS, type BrandSectionId } from '#lib/data/brandSections';

	interface Props {
		testIdPrefix?: string;
	}

	let { testIdPrefix = 'brand-toc' }: Props = $props();

	const isEn = $derived($locale === 'en');

	type TocIcon =
		| { type: 'img'; src: string }
		| { type: 'palette' }
		| { type: 'type' }
		| { type: 'overview' };

	const icons: Record<BrandSectionId, TocIcon> = {
		crest: { type: 'img', src: '/brand/emblem/preview/emblem-color.webp' },
		'crest-in-hands': {
			type: 'img',
			src: '/brand/big-emblem/preview/big-emblem-2025-color-color-hands-yellow-bg-text.webp'
		},
		elements: { type: 'img', src: '/brand/elements/preview/element-mask-happy-white.webp' },
		avatars: { type: 'img', src: '/brand/avatar/preview/avatar-round.webp' },
		'uart-theatre': { type: 'img', src: '/brand/theatre-projects/preview/uart-logo-square-light.webp' },
		'pro-teatr': { type: 'img', src: '/brand/theatre-projects/preview/pro-teatr-logo-square-light.webp' },
		colors: { type: 'palette' },
		typography: { type: 'type' },
		particles: { type: 'img', src: '/miniIcon/svg/t4_logo_IndividualParticles_MiniIcon08_2026.svg' },
		'ai-styles': { type: 'img', src: '/brand/ai-remake/romanesque-stone.webp' }
	};

	const sections = [
		{ ...BRAND_OVERVIEW, icon: { type: 'overview' } as TocIcon },
		...BRAND_SECTIONS.map((s) => ({ ...s, icon: icons[s.id] }))
	];

	let activeId = $state<string>(BRAND_OVERVIEW.id);
	let host = $state<HTMLElement | null>(null);

	/** На телефоні панель ширша за екран: активна кнопка мусить бути видна. */
	$effect(() => {
		const list = host?.firstElementChild;
		const button = list?.querySelector(`[href="#${activeId}"]`);
		if (!list || !button) return;

		const listBox = list.getBoundingClientRect();
		const box = button.getBoundingClientRect();
		list.scrollLeft += box.left - listBox.left - (listBox.width - box.width) / 2;
	});

	$effect(() => {
		if (typeof window === 'undefined') return;

		const targets = sections
			.map((s) => document.getElementById(s.id))
			.filter((el): el is HTMLElement => el !== null);

		if (targets.length === 0) return;

		const sync = () => {
			const line = window.innerHeight * 0.35;
			let current = targets[0];
			for (const t of targets) {
				if (t.getBoundingClientRect().top > line) break;
				current = t;
			}
			activeId = current.id;

			if (window.innerWidth <= 900 && host) {
				const footer = document.getElementById('main-footer') ?? document.querySelector('footer');
				const overlap = footer ? Math.max(0, window.innerHeight - footer.getBoundingClientRect().top) : 0;
				host.style.setProperty('--toc-bottom-offset', `${overlap}px`);
			} else if (host) {
				host.style.setProperty('--toc-bottom-offset', '0px');
			}
		};

		let queued = false;
		const onScroll = () => {
			if (queued) return;
			queued = true;
			requestAnimationFrame(() => {
				sync();
				queued = false;
			});
		};

		sync();
		window.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('resize', onScroll);
		return () => {
			window.removeEventListener('scroll', onScroll);
			window.removeEventListener('resize', onScroll);
		};
	});
</script>

<nav
	class="brand-toc"
	bind:this={host}
	aria-label={isEn ? 'Brandbook Contents' : 'Зміст брендбуку'}
	data-testid={`${testIdPrefix}-nav`}
>
	<div class="toc-list" data-testid={`${testIdPrefix}-list`}>
		{#each sections as item (item.id)}
			{@const name = isEn ? item.nameEn : item.nameUk}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a
				href="#{item.id}"
				class="toc-btn"
				class:active={activeId === item.id}
				aria-current={activeId === item.id ? 'true' : undefined}
				aria-label={name}
				data-testid={`${testIdPrefix}-link-${item.id}-btn`}
			>
				<span class="toc-badge">
					{#if item.icon.type === 'img'}
						<img
							src={staticAsset(item.icon.src)}
							alt=""
							aria-hidden="true"
							width="40"
							height="40"
							class="toc-img"
							class:toc-img--crest={item.id === 'crest' || item.id === 'crest-in-hands'}
							class:toc-img--particle={item.id === 'particles'}
							loading="lazy"
						/>
					{:else if item.icon.type === 'palette'}
						<div class="toc-palette" aria-hidden="true">
							<span class="dot dot--yellow"></span>
							<span class="dot dot--blue"></span>
							<span class="dot dot--red"></span>
						</div>
					{:else if item.icon.type === 'type'}
						<div class="toc-type" aria-hidden="true"></div>
					{:else}
						<LayoutGrid size={22} class="toc-grid" aria-hidden="true" />
					{/if}
				</span>

				<span class="toc-tooltip" role="tooltip">
					{name}
				</span>
			</a>
		{/each}
	</div>
</nav>

<style>
	.brand-toc {
		position: sticky;
		top: 50%;
		transform: translateY(-50%);
		align-self: start;
		z-index: 25;
	}

	.toc-list {
		display: flex;
		flex-direction: column;
		gap: clamp(3px, 0.8dvh, 8px);
		background: var(--bg-card, rgba(255, 255, 255, 0.9));
		backdrop-filter: blur(12px);
		padding: 0.6rem;
		border-radius: 18px;
		border: 1px solid var(--color-border);
		box-shadow: 0 8px 30px rgba(0, 0, 0, 0.06);
		width: fit-content;
	}

	.toc-btn {
		position: relative;
		display: flex; align-items: center; justify-content: center;
		--toc-size: clamp(34px, calc((100dvh - 20rem) / 11), 48px);
		width: var(--toc-size); height: var(--toc-size);
		border-radius: 12px;
		background: var(--color-surface, #ffffff);
		border: 2px solid transparent;
		text-decoration: none;
		transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
		cursor: pointer;
	}

	.toc-btn:hover {
		transform: scale(1.06);
		border-color: var(--accent-text, #00b5ec);
	}

	.toc-btn.active {
		border-color: var(--palette-yellow, #ffed00);
		box-shadow: 0 0 0 3px rgba(255, 237, 0, 0.35);
		background: var(--color-surface, #ffffff);
	}

	.toc-badge {
		width: 100%; height: 100%;
		display: flex; align-items: center; justify-content: center;
		padding: 0.35rem; box-sizing: border-box;
	}

	.toc-img, .toc-img--crest, .toc-img--particle {
		width: 100%; height: 100%; object-fit: contain; display: block;
	}
	.toc-img--particle { transition: filter 0.15s ease; }

	:global(html[data-theme='dark']) .toc-img--particle, :global(html[data-theme='dark-cyan']) .toc-img--particle,
	:global(html[data-theme='dark-blue']) .toc-img--particle, :global(html.dark-theme) .toc-img--particle,
	:global(html.dark-cyan-theme) .toc-img--particle, :global(html.dark-blue-theme) .toc-img--particle {
		filter: brightness(0) invert(0.92);
	}

	@media (prefers-color-scheme: dark) {
		:global(html:not([data-theme])) .toc-img--particle { filter: brightness(0) invert(0.92); }
	}

	.toc-palette { display: flex; gap: 3px; align-items: center; justify-content: center; }
	.dot { width: 9px; height: 9px; border-radius: 50%; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2); }
	.dot--yellow { background: #ffed00; }
	.dot--blue { background: #00b5ec; }
	.dot--red { background: #e20413; }

	.toc-type {
		font-family: 'e-Ukraine', sans-serif;
		font-weight: 800;
		font-size: 1.1rem;
		color: var(--text-title);
		letter-spacing: -0.04em;
	}

	.toc-badge :global(.toc-grid) {
		color: var(--text-title);
	}

	.toc-type::before {
		content: 'eU';
	}

	.toc-tooltip {
		position: absolute;
		left: calc(100% + 12px);
		top: 50%;
		transform: translateY(-50%) translateX(-6px);
		background: var(--palette-black, #1d1d1d);
		color: #ffffff;
		padding: 0.35rem 0.7rem;
		border-radius: 8px;
		font-size: 0.8rem;
		font-weight: 700;
		white-space: nowrap;
		pointer-events: none;
		opacity: 0;
		visibility: hidden;
		transition: opacity 0.15s ease, transform 0.15s ease, visibility 0.15s ease;
		box-shadow: 0 4px 14px rgba(0, 0, 0, 0.2);
		z-index: 30;
	}

	.toc-tooltip::before {
		content: '';
		position: absolute;
		right: 100%;
		top: 50%;
		transform: translateY(-50%);
		border: 5px solid transparent;
		border-right-color: var(--palette-black, #1d1d1d);
	}

	.toc-btn:hover .toc-tooltip,
	.toc-btn:focus-visible .toc-tooltip {
		opacity: 1;
		visibility: visible;
		transform: translateY(-50%) translateX(0);
	}

	@media (max-width: 900px) {
		.brand-toc {
			position: fixed;
			top: auto;
			bottom: calc(max(0.5rem, env(safe-area-inset-bottom, 0.5rem)) + var(--toc-bottom-offset, 0px));
			left: 50%;
			transform: translateX(-50%);
			width: calc(100% - 1rem);
			max-width: 480px;
			z-index: 45;
			pointer-events: none;
		}

		.toc-list {
			pointer-events: auto;
			flex-direction: row;
			flex-wrap: nowrap;
			justify-content: space-between;
			overflow-x: auto;
			scrollbar-width: none;
			width: 100%;
			max-width: 100%;
			box-sizing: border-box;
			gap: clamp(2px, 1.2vw, 6px);
			padding: 0.35rem 0.45rem;
			border-radius: 14px;
			background: var(--bg-card, rgba(255, 255, 255, 0.94));
			backdrop-filter: blur(16px);
			box-shadow: 0 4px 20px rgba(0, 0, 0, 0.16);
		}

		.toc-list::-webkit-scrollbar {
			display: none;
		}

		.toc-btn {
			width: 40px;
			height: 40px;
			flex-shrink: 0;
			border-radius: 8px;
		}

		.toc-badge {
			padding: 0.18rem;
		}

		.toc-type {
			font-size: 0.82rem;
		}

		.dot {
			width: 6px;
			height: 6px;
		}

		.toc-tooltip {
			display: none;
		}
	}
</style>
