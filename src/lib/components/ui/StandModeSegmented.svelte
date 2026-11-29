<script lang="ts">
	import type { QrStrings } from '$lib/data/qrStrings';
	import { standMode, type ContactMode } from '$lib/services/standMode.svelte';

	const MODE_OPTIONS: ContactMode[] = ['messengers', 'adaptive', 'qr'];

	let { qrStrings }: { qrStrings: QrStrings } = $props();
</script>

<div class="stand-menu" data-testid="qr-stand-menu">
	<span class="stand-menu-label">{qrStrings.modeLabel}</span>
	<div class="ios-segmented" role="radiogroup" aria-label={qrStrings.modeLabel}>
		{#each MODE_OPTIONS as modeOption (modeOption)}
			<button
				type="button"
				role="radio"
				aria-checked={standMode.mode === modeOption}
				class="ios-segmented-btn"
				class:active={standMode.mode === modeOption}
				data-testid="qr-mode-{modeOption}-btn"
				onclick={() => standMode.setMode(modeOption)}
			>
				{qrStrings.modeOptions[modeOption]}
			</button>
		{/each}
	</div>
	<p class="stand-hint">{qrStrings.modeHints[standMode.mode]}</p>
</div>

<style>
	.stand-menu {
		width: 100%;
		padding: 12px;
		border-radius: 16px;
		background: rgba(128, 128, 128, 0.14);
		border: var(--hairline-width) solid var(--border-main);
		display: flex;
		flex-direction: column;
		gap: 8px;
		text-align: center;
	}

	.stand-menu-label {
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--text-muted);
	}

	.ios-segmented {
		display: flex;
		flex-wrap: wrap;
		gap: 3px;
		padding: 3px;
		border-radius: 12px;
		background: rgba(120, 120, 128, 0.24);
	}

	.ios-segmented-btn {
		flex: 1 1 auto;
		min-width: 0;
		border: none;
		background: transparent;
		color: var(--text-main);
		font-size: 0.78rem;
		font-weight: 600;
		line-height: 1.2;
		white-space: nowrap;
		padding: 7px 10px;
		border-radius: 9px;
		cursor: pointer;
		transition: background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
	}

	.ios-segmented-btn.active {
		background: rgba(255, 255, 255, 0.92);
		color: #111827;
		box-shadow: 0 2px 6px rgba(0, 0, 0, 0.18);
	}

	.stand-hint {
		margin: 0;
		font-size: 0.78rem;
		line-height: 1.35;
		color: var(--text-muted);
	}
</style>
