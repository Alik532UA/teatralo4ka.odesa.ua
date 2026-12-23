<script lang="ts">
	import { locale } from 'svelte-i18n';
	import { ShieldCheck } from '@lucide/svelte';
	import BrandOverviewStage from './BrandOverviewStage.svelte';
	import {
		BRAND_GROUPS,
		BRAND_OVERVIEW,
		BRAND_RULES_ANCHOR,
		BRAND_SECTIONS,
		brandCountLabel
	} from '#lib/data/brandSections';

	interface Props {
		testIdPrefix?: string;
	}

	let { testIdPrefix = 'brand-overview' }: Props = $props();

	const isEn = $derived($locale === 'en');
</script>

<nav
	id={BRAND_OVERVIEW.id}
	class="brand-overview"
	aria-labelledby="brand-overview-heading"
	data-testid={`${testIdPrefix}-nav`}
>
	<div class="overview-head">
		<h2
			id="brand-overview-heading"
			class="overview-title"
			data-testid={`${testIdPrefix}-title`}
		>
			{isEn ? BRAND_OVERVIEW.nameEn : BRAND_OVERVIEW.nameUk}
		</h2>
		<span class="overview-count" data-testid={`${testIdPrefix}-count`}>
			{BRAND_SECTIONS.length}
		</span>
	</div>

	{#each BRAND_GROUPS as group (group.id)}
		<div class="overview-group">
			<div class="group-head">
				<h3 class="group-title">{isEn ? group.nameEn : group.nameUk}</h3>
				{#if group.id === 'identity'}
					<a href="#{BRAND_RULES_ANCHOR}" class="rules-link" data-testid={`${testIdPrefix}-rules-link`}>
						<ShieldCheck size={14} aria-hidden="true" />
						<span>{isEn ? 'Usage rules' : 'Правила використання'}</span>
					</a>
				{/if}
			</div>

			<ul class="tiles tiles--{group.id}" data-testid={`${testIdPrefix}-${group.id}-list`}>
				{#each BRAND_SECTIONS as section, index (section.id)}
					{#if section.group === group.id}
						<li class="tile-item">
							<a href="#{section.id}" class="tile" data-testid={`${testIdPrefix}-${section.id}-link`}>
								<BrandOverviewStage id={section.id} />
								<span class="tile-meta">
									<span class="tile-num">{String(index + 1).padStart(2, '0')}</span>
									<span class="tile-text">
										<span class="tile-name">{isEn ? section.nameEn : section.nameUk}</span>
										<span class="tile-count">{brandCountLabel(section, isEn)}</span>
									</span>
								</span>
							</a>
						</li>
					{/if}
				{/each}
			</ul>
		</div>
	{/each}
</nav>

<style>
	.brand-overview {
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		background: var(--bg-card);
		border: 1px solid var(--color-border);
		border-radius: 20px;
		padding: clamp(0.85rem, 1.8vw, 1.25rem);
		min-width: 0;
	}

	.overview-head,
	.group-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
	}

	.overview-title {
		margin: 0;
		font-size: 1.15rem;
		font-weight: 800;
		color: var(--text-title);
	}

	.overview-count {
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--accent-text);
		border: 1px solid var(--color-border);
		border-radius: 999px;
		padding: 0.1rem 0.65rem;
		font-variant-numeric: tabular-nums;
	}

	.overview-group {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		min-width: 0;
	}

	.group-title {
		margin: 0;
		font-size: 0.8rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--text-muted);
	}

	.rules-link {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 24px;
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--accent-text);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.tiles {
		display: grid;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tiles--identity {
		grid-template-columns: repeat(6, minmax(0, 1fr));
	}

	.tiles--style {
		grid-template-columns: repeat(4, minmax(0, 1fr));
	}

	.tile-item {
		display: flex;
		min-width: 0;
	}

	.tile {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		width: 100%;
		min-width: 0;
		padding: 0.45rem;
		border: 1.5px solid var(--color-border);
		border-radius: 14px;
		background: var(--color-surface);
		color: var(--text-main);
		text-decoration: none;
		transition:
			transform 0.15s ease,
			border-color 0.15s ease;
	}

	.tile:hover,
	.tile:focus-visible {
		border-color: var(--accent-text);
		transform: translateY(-2px);
	}

	.tile-meta {
		display: flex;
		align-items: baseline;
		gap: 0.4rem;
		padding: 0 0.2rem 0.1rem;
		min-width: 0;
	}

	.tile-num {
		font-size: 0.74rem;
		font-weight: 800;
		color: var(--accent-text);
		font-variant-numeric: tabular-nums;
	}

	.tile-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.tile-name {
		font-size: 0.84rem;
		font-weight: 700;
		line-height: 1.3;
		color: var(--text-title);
		overflow-wrap: anywhere;
	}

	.tile-count {
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	@container (max-width: 960px) {
		.tiles--identity {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		.tiles--style {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@container (max-width: 520px) {
		.tiles {
			gap: 0.5rem;
		}

		.tiles--identity {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 768px) {
		.brand-overview {
			background: transparent;
			border: none;
			border-radius: 0;
			padding: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}

		.tile:hover,
		.tile:focus-visible {
			transform: none;
		}
	}
</style>
