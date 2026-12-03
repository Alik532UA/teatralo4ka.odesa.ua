<script lang="ts">
	import { t } from 'svelte-i18n';
	import { X, ExternalLink, HelpCircle, Info } from '@lucide/svelte';

	interface Props {
		standalonePath: string;
		fallbackUrl: string;
		openInNewTabLabel: string;
		closeLabel: string;
		onclose: () => void;
	}

	let { standalonePath, fallbackUrl, openInNewTabLabel, closeLabel, onclose }: Props = $props();
	let activePopover = $state<'info' | 'fallback' | null>(null);

	function togglePopover(kind: 'info' | 'fallback') {
		activePopover = activePopover === kind ? null : kind;
	}
</script>

<div class="form-modal__actions">
	<div class="form-modal__help-wrap">
		<button
			type="button"
			class="form-modal__action-btn"
			aria-label={$t('questionnaire.headerInfoAria')}
			aria-expanded={activePopover === 'info'}
			onclick={() => togglePopover('info')}
			data-testid="graduate-form-info-btn"
		>
			<Info size={18} aria-hidden="true" />
		</button>
		<div class="form-modal__help-popover" class:is-open={activePopover === 'info'} role="tooltip">
			<p>{$t('questionnaire.headerInfoText')}</p>
		</div>
	</div>

	<div class="form-modal__help-wrap">
		<button
			type="button"
			class="form-modal__action-btn"
			aria-label={$t('questionnaire.headerFallbackAria')}
			aria-expanded={activePopover === 'fallback'}
			onclick={() => togglePopover('fallback')}
			data-testid="graduate-form-help-btn"
		>
			<HelpCircle size={18} aria-hidden="true" />
		</button>
		<div class="form-modal__help-popover" class:is-open={activePopover === 'fallback'} role="tooltip">
			<p>{$t('questionnaire.headerFallbackTitle')}</p>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a href={fallbackUrl} target="_blank" rel="noopener noreferrer" data-testid="gq-fallback-google-link">
				{$t('questionnaire.headerFallbackLink')} <ExternalLink size={12} aria-hidden="true" />
			</a>
		</div>
	</div>

	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a href={standalonePath} target="_blank" rel="noopener noreferrer" class="form-modal__action-btn" title={openInNewTabLabel} aria-label={openInNewTabLabel} data-testid="graduate-form-external-link">
		<ExternalLink size={18} aria-hidden="true" />
	</a>

	<button
		type="button"
		class="form-modal__action-btn form-modal__close-btn"
		onclick={onclose}
		aria-label={closeLabel}
		data-testid="graduate-form-close-btn"
	>
		<X size={20} aria-hidden="true" />
	</button>
</div>

<style>
	.form-modal__actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-shrink: 0;
	}

	.form-modal__action-btn {
		display: grid;
		place-items: center;
		width: 38px;
		height: 38px;
		border-radius: 50%;
		background: var(--bg-page);
		border: var(--hairline-width) solid var(--border-main);
		color: var(--text-main);
		cursor: pointer;
		text-decoration: none;
	}

	@container (max-width: 720px) {
		.form-modal__actions {
			gap: 0.3rem;
		}

		.form-modal__action-btn {
			width: 30px;
			height: 30px;
		}

		.form-modal__action-btn :global(svg) {
			width: 15px;
			height: 15px;
		}

		.form-modal__help-wrap {
			position: static;
		}

		.form-modal__help-popover {
			left: 0.75rem;
			right: 0.75rem;
			top: calc(100% + 4px);
			width: auto;
		}
	}

	.form-modal__action-btn:hover {
		border-color: var(--accent-primary);
	}

	.form-modal__help-wrap {
		position: relative;
	}

	.form-modal__help-popover {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		width: min(300px, 80vw);
		padding: 0.75rem 0.9rem;
		border-radius: 0.9rem;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card);
		color: var(--text-main);
		box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
		font-size: 0.84rem;
		line-height: 1.45;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		opacity: 0;
		visibility: hidden;
		pointer-events: none;
		transform: translateY(-4px);
		transition: opacity 0.15s ease, transform 0.15s ease, visibility 0.15s ease;
		z-index: 25;
	}

	.form-modal__help-popover::before {
		content: '';
		position: absolute;
		top: -10px;
		left: 0;
		right: 0;
		height: 10px;
	}

	.form-modal__help-wrap:hover .form-modal__help-popover,
	.form-modal__help-wrap:focus-within .form-modal__help-popover,
	.form-modal__help-popover.is-open {
		opacity: 1;
		visibility: visible;
		pointer-events: auto;
		transform: translateY(0);
	}

	.form-modal__help-popover p {
		margin: 0;
		opacity: 0.9;
	}

	.form-modal__help-popover a {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		color: var(--accent-text);
		text-decoration: underline;
		font-weight: 600;
	}
</style>
