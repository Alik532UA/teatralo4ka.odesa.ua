<script lang="ts">
	import { asset } from '$app/paths';
	import { Phone, Plus, Send, X } from 'lucide-svelte';
	import { t } from 'svelte-i18n';
	import {
		MAX_CONTACT_PHONES,
		MAX_CONTACT_TELEGRAMS
	} from '$lib/schemas/graduateContacts';
	import {
		formatPhoneDisplay,
		normalizePhoneNumber,
		normalizeTelegramHandle
	} from '$lib/utils/contactLinks';

	export interface PhoneRow {
		id: number;
		value: string;
		hideTg: boolean;
	}

	export interface TelegramRow {
		id: number;
		value: string;
	}

	interface Props {
		phoneRows: PhoneRow[];
		telegramRows: TelegramRow[];
		onAddPhone: () => void;
		onAddTelegram: () => void;
		onPhoneInput: (idx: number, raw: string) => void;
		onRemovePhone: (idx: number) => void;
		onTogglePhoneTg: (idx: number) => void;
		onTelegramInput: (idx: number, raw: string) => void;
		onRemoveTelegram: (idx: number) => void;
	}

	let {
		phoneRows,
		telegramRows,
		onAddPhone,
		onAddTelegram,
		onPhoneInput,
		onRemovePhone,
		onTogglePhoneTg,
		onTelegramInput,
		onRemoveTelegram
	}: Props = $props();
</script>

<div class="cch__field">
	<span class="cch__label"><Phone size={14} aria-hidden="true" /><span>{$t('admin.contacts.formPhonesLabel')}</span></span>
	<div class="cch__rows">
		{#each phoneRows as row, idx (row.id)}
			{@const normalized = normalizePhoneNumber(row.value)}
			<div class="cch__row-wrap">
				<div class="cch__row">
					<input
						type="tel"
						class="cch__input"
						value={row.value}
						oninput={(e) => onPhoneInput(idx, e.currentTarget.value)}
						placeholder={$t('admin.contacts.formPhonePlaceholder')}
						aria-label={$t('admin.contacts.formPhoneAria', { values: { index: idx + 1 } })}
						data-testid={`admin-contact-phone-${idx}-input`}
					/>
					<button
						type="button"
						class="cch__tg-toggle"
						class:is-off={row.hideTg}
						aria-pressed={row.hideTg}
						onclick={() => onTogglePhoneTg(idx)}
						title={row.hideTg ? $t('admin.contacts.formTgToggleOffTitle') : $t('admin.contacts.formTgToggleOnTitle')}
						aria-label={row.hideTg
							? $t('admin.contacts.formTgToggleEnableAria', { values: { index: idx + 1 } })
							: $t('admin.contacts.formTgToggleDisableAria', { values: { index: idx + 1 } })}
						data-testid={`admin-contact-phone-${idx}-tg-toggle-btn`}
					>
						<img src={asset('/social_media/social_media_telegram_se512.svg')} alt="" width="13" height="13" aria-hidden="true" class="cch__tg-icon" /><span aria-hidden="true">{row.hideTg ? '✕' : '?'}</span>
					</button>
					<button
						type="button"
						class="cch__rm-btn"
						onclick={() => onRemovePhone(idx)}
						aria-label={$t('admin.contacts.formPhoneRemoveAria', { values: { index: idx + 1 } })}
						title={$t('admin.contacts.formRemoveTitle')}
					>
						<X size={14} aria-hidden="true" />
					</button>
				</div>
				{#if normalized && normalized !== row.value.trim()}
					<span class="cch__preview">{formatPhoneDisplay(normalized)}</span>
				{/if}
			</div>
		{/each}
	</div>
	{#if phoneRows.length < MAX_CONTACT_PHONES}
		<button
			type="button"
			class="btn btn-outline btn-sm cch__add-btn"
			onclick={onAddPhone}
			data-testid="admin-contact-add-phone-btn"
		>
			<Plus size={14} aria-hidden="true" /><span>{$t('admin.contacts.formAddPhone')}</span>
		</button>
	{/if}
	<span class="cch__hint">{$t('admin.contacts.formPhonesHint')}</span>
</div>

<div class="cch__field">
	<span class="cch__label"><Send size={14} aria-hidden="true" /><span>Telegram</span></span>
	<div class="cch__rows">
		{#each telegramRows as row, idx (row.id)}
			{@const normalized = normalizeTelegramHandle(row.value)}
			<div class="cch__row-wrap">
				<div class="cch__row">
					<input
						type="text"
						class="cch__input"
						value={row.value}
						oninput={(e) => onTelegramInput(idx, e.currentTarget.value)}
						placeholder={$t('admin.contacts.formTgPlaceholder')}
						aria-label={$t('admin.contacts.formTgAria', { values: { index: idx + 1 } })}
						data-testid={`admin-contact-telegram-${idx}-input`}
					/>
					<button
						type="button"
						class="cch__rm-btn"
						onclick={() => onRemoveTelegram(idx)}
						aria-label={$t('admin.contacts.formTgRemoveAria', { values: { index: idx + 1 } })}
						title={$t('admin.contacts.formRemoveTitle')}
					>
						<X size={14} aria-hidden="true" />
					</button>
				</div>
				{#if normalized && `@${normalized}` !== row.value.trim()}
					<span class="cch__preview">@{normalized}</span>
				{/if}
			</div>
		{/each}
	</div>
	{#if telegramRows.length < MAX_CONTACT_TELEGRAMS}
		<button
			type="button"
			class="btn btn-outline btn-sm cch__add-btn"
			onclick={onAddTelegram}
			data-testid="admin-contact-add-telegram-btn"
		>
			<Plus size={14} aria-hidden="true" /><span>{$t('admin.contacts.formAddTg')}</span>
		</button>
	{/if}
	<span class="cch__hint">{$t('admin.contacts.formTgHint')}</span>
</div>

<style>
	.cch__field { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
	.cch__label { display: inline-flex; align-items: center; gap: 0.38rem; font-size: 0.88rem; font-weight: 600; color: var(--text-title); white-space: nowrap; }
	.cch__hint { font-size: 0.78rem; color: var(--text-muted); line-height: 1.3; }
	.cch__rows, .cch__row-wrap { display: flex; flex-direction: column; gap: 0.4rem; }
	.cch__row { display: flex; align-items: center; gap: 0.35rem; }
	.cch__input {
		flex: 1 1 auto; min-width: 0; width: 100%; min-height: 2.55rem; padding: 0.48rem 0.75rem; border-radius: 0.7rem;
		border: var(--hairline-width) solid var(--border-main); background: var(--bg-page);
		color: var(--text-main); font: inherit; font-size: 0.94rem; outline: none;
	}
	.cch__input:focus { border-color: var(--accent-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 22%, transparent); }
	.cch__preview { font-size: 0.76rem; font-weight: 600; color: var(--accent-text); padding-left: 0.25rem; }
	.cch__tg-toggle, .cch__rm-btn {
		display: inline-flex; align-items: center; justify-content: center; gap: 0.15rem; flex-shrink: 0;
		height: 2.55rem; min-width: 2.35rem; padding: 0 0.45rem; border-radius: 0.7rem; cursor: pointer;
		border: var(--hairline-width) solid var(--border-main); background: var(--bg-page); color: var(--text-muted); font-size: 0.75rem; font-weight: 700;
	}
	.cch__tg-icon { filter: grayscale(1); opacity: 0.72; }
	.cch__tg-toggle.is-off { opacity: 0.75; border-style: dashed; color: var(--status-danger); border-color: var(--status-danger); }
	.cch__tg-toggle:hover, .cch__rm-btn:hover { border-color: var(--accent-primary); color: var(--text-main); }
	.cch__add-btn { align-self: flex-start; }
</style>
