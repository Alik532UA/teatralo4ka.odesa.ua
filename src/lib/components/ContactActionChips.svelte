<script lang="ts">
	import { asset } from '$app/paths';
	import { Check, Copy, Phone } from '@lucide/svelte';
	import { t } from 'svelte-i18n';
	import {
		formatPhoneDisplay,
		phoneTelegramHref,
		phoneTelHref,
		telegramHandleHref
	} from '#lib/utils/contactLinks';

	interface Props {
		phones: string[];
		telegrams: string[];
		hiddenTelegramPhones?: string[];
		tone?: 'admin' | 'galaxy';
		layout?: 'row' | 'column';
		testIdPrefix?: string;
		onCopy?: (val: string) => void;
		/** Текст, що вже стоятиме в полі вводу Telegram. Людина надсилає його сама. */
		draft?: string | null;
	}

	let {
		phones,
		telegrams,
		hiddenTelegramPhones = [],
		tone = 'admin',
		layout = 'row',
		testIdPrefix = 'contact-action',
		onCopy,
		draft = null
	}: Props = $props();

	let copiedVal = $state('');
	let copyTimer: ReturnType<typeof setTimeout> | undefined;
	const hiddenSet = $derived(new Set(hiddenTelegramPhones));

	$effect(() => {
		return () => {
			if (copyTimer) clearTimeout(copyTimer);
		};
	});

	const withDraft = (href: string) => (draft && href !== '#' ? `${href}?text=${encodeURIComponent(draft)}` : href);

	async function copyText(val: string) {
		try {
			await navigator.clipboard.writeText(val);
			copiedVal = val;
			onCopy?.(val);
			if (copyTimer) clearTimeout(copyTimer);
			copyTimer = setTimeout(() => {
				if (copiedVal === val) copiedVal = '';
			}, 2000);
		} catch {
			// Буфер обміну може бути заблокований політикою браузера.
		}
	}
</script>

<ul class="cac-list" class:cac-list--column={layout === 'column'} class:cac-list--galaxy={tone === 'galaxy'}>
	{#each phones as phone (phone)}
		<li class="cac-row">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a href={phoneTelHref(phone)} class="cac-chip" rel="external" title={$t('admin.contacts.callTitle')} data-testid="{testIdPrefix}-phone-link">
				<Phone size={13} aria-hidden="true" />
				<span>{formatPhoneDisplay(phone)}</span>
			</a>
			<button
				type="button"
				class="cac-copy"
				class:is-copied={copiedVal === phone}
				onclick={() => copyText(phone)}
				aria-label={$t('admin.contacts.copyPhoneAria', { values: { phone } })}
				title={$t('admin.contacts.copyPhoneTitle')}
				data-testid="{testIdPrefix}-copy-phone-btn"
			>
				{#if copiedVal === phone}
					<Check size={13} aria-hidden="true" />
				{:else}
					<Copy size={13} aria-hidden="true" />
				{/if}
			</button>
			{#if !hiddenSet.has(phone)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a
					href={withDraft(phoneTelegramHref(phone))}
					class="cac-guess"
					target="_blank"
					rel="external noopener noreferrer"
					title={$t('admin.contacts.tgGuessTitle')}
					aria-label={$t('admin.contacts.tgGuessAria', { values: { phone } })}
					data-testid="{testIdPrefix}-tg-guess-link"
				>
					<img src={asset('social_media/social_media_telegram_se512.svg')} alt="" width="14" height="14" aria-hidden="true" />
					<span class="cac-guess__q" aria-hidden="true">?</span>
				</a>
			{/if}
		</li>
	{/each}

	{#each telegrams as tg (tg)}
		<li class="cac-row">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a
				href={withDraft(telegramHandleHref(tg))}
				class="cac-chip cac-chip--tg"
				target="_blank"
				rel="external noopener noreferrer"
				title={$t('admin.contacts.tgConfirmedTitle', { values: { handle: tg } })}
				data-testid="{testIdPrefix}-handle-link"
			>
				<img src={asset('social_media/social_media_telegram_se512.svg')} alt="" width="14" height="14" aria-hidden="true" />
				<span>@{tg}</span>
			</a>
			<button
				type="button"
				class="cac-copy"
				class:is-copied={copiedVal === `@${tg}`}
				onclick={() => copyText(`@${tg}`)}
				aria-label={$t('admin.contacts.copyTgAria', { values: { handle: tg } })}
				title={$t('admin.contacts.copyTitle')}
				data-testid="{testIdPrefix}-copy-handle-btn"
			>
				{#if copiedVal === `@${tg}`}
					<Check size={13} aria-hidden="true" />
				{:else}
					<Copy size={13} aria-hidden="true" />
				{/if}
			</button>
		</li>
	{/each}
</ul>

<style>
	.cac-list { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
	.cac-list--column { flex-direction: column; align-items: flex-start; gap: 0.35rem; }
	.cac-row { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.32rem; }
	.cac-chip {
		display: inline-flex; align-items: center; gap: 0.34rem; min-height: 1.9rem; padding: 0.24rem 0.62rem; border-radius: 9999px;
		border: var(--hairline-width) solid var(--border-main); background: var(--bg-page); color: var(--text-main);
		text-decoration: none; font-size: 0.82rem; font-weight: 600; font-variant-numeric: tabular-nums;
		transition: border-color 0.15s ease, background 0.15s ease;
	}
	.cac-chip:hover { border-color: var(--accent-primary); background: color-mix(in srgb, var(--accent-primary) 8%, var(--bg-page)); }
	.cac-chip--tg img { border-radius: 9999px; }
	.cac-guess {
		display: inline-flex; align-items: center; gap: 0.18rem; min-height: 1.9rem; padding: 0.22rem 0.5rem; border-radius: 9999px;
		border: 1px dashed color-mix(in srgb, var(--text-muted) 45%, var(--border-main));
		background: color-mix(in srgb, var(--text-muted) 10%, transparent); color: var(--text-muted);
		text-decoration: none; font-size: 0.72rem; font-weight: 700; transition: border-color 0.15s ease, color 0.15s ease;
	}
	.cac-guess img { border-radius: 9999px; filter: grayscale(1); opacity: 0.72; transition: filter 0.15s ease, opacity 0.15s ease; }
	.cac-guess:hover { border-color: var(--text-muted); color: var(--text-main); }
	.cac-guess:hover img { filter: grayscale(0.2); opacity: 1; }
	.cac-guess__q { line-height: 1; }
	.cac-copy {
		display: inline-grid; place-items: center; width: 1.9rem; height: 1.9rem; border-radius: 9999px;
		border: var(--hairline-width) solid var(--border-main); background: transparent; color: var(--text-muted); cursor: pointer;
		transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
	}
	.cac-copy:hover {
		color: var(--text-main); border-color: var(--accent-primary);
		background: color-mix(in srgb, var(--accent-primary) 10%, transparent);
	}
	.cac-copy.is-copied {
		color: var(--status-success); border-color: var(--status-success);
		background: color-mix(in srgb, var(--status-success) 14%, transparent);
	}
	.cac-list--galaxy .cac-chip {
		font-size: 0.78rem; color: var(--galaxy-text);
		border-color: color-mix(in srgb, var(--galaxy-accent) 32%, transparent);
		background: color-mix(in srgb, var(--galaxy-accent) 12%, transparent);
	}
	.cac-list--galaxy .cac-chip:hover { border-color: var(--galaxy-accent); }
	.cac-list--galaxy .cac-guess {
		color: var(--galaxy-muted);
		border-color: color-mix(in srgb, var(--galaxy-muted) 38%, transparent);
		background: color-mix(in srgb, var(--galaxy-muted) 10%, transparent);
	}
	.cac-list--galaxy .cac-guess:hover { color: var(--galaxy-text); border-color: var(--galaxy-muted); }
	.cac-list--galaxy .cac-copy {
		width: 1.6rem; height: 1.6rem; color: var(--galaxy-muted);
		border-color: color-mix(in srgb, var(--galaxy-muted) 32%, transparent);
	}
	.cac-list--galaxy .cac-copy:hover { color: var(--galaxy-text); border-color: var(--galaxy-accent); }
</style>
