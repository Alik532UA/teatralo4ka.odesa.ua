<script lang="ts">
	import { asset } from '$app/paths';
	import { Lock, Phone, Plus, Save, Send, X } from 'lucide-svelte';
	import { t } from 'svelte-i18n';
	import graduatesIndex from '$lib/data/graduates.index.json';
	import type { GraduateIndexEntry } from '$lib/data/graduates';
	import {
		MAX_CONTACT_PHONES,
		MAX_CONTACT_TELEGRAMS,
		type GraduateContact
	} from '$lib/schemas/graduateContacts';
	import { graduateContactsService } from '$lib/services/graduateContacts.svelte';
	import { toast } from '$lib/controllers/toast.svelte';
	import {
		formatPhoneDisplay,
		normalizePhoneNumber,
		normalizeTelegramHandle
	} from '$lib/utils/contactLinks';
	import GraduatePicker from './GraduatePicker.svelte';

	interface Props {
		initial: GraduateContact | null;
		onSaved: () => Promise<void> | void;
		onCancel: () => void;
	}

	interface PhoneRow {
		value: string;
		hideTg: boolean;
	}

	let { initial, onSaved, onCancel }: Props = $props();

	const BY_ID = new Map((graduatesIndex as GraduateIndexEntry[]).map((g) => [g.id, g]));

	let graduateId = $state('');
	let name = $state('');
	let phoneRows = $state<PhoneRow[]>([{ value: '', hideTg: false }]);
	let telegramRows = $state<string[]>(['']);
	let note = $state('');
	let saving = $state(false);

	$effect(() => {
		const hiddenSet = new Set(initial?.hiddenTelegramPhones ?? []);
		graduateId = initial?.graduateId ?? '';
		name = initial?.name ?? '';
		phoneRows = initial?.phones.length
			? initial.phones.map((p) => ({ value: p, hideTg: hiddenSet.has(p) }))
			: [{ value: '', hideTg: false }];
		telegramRows = initial?.telegrams.length ? initial.telegrams.map((tg) => `@${tg}`) : [''];
		note = initial?.note ?? '';
	});

	const validPhonePairs = $derived.by(() => {
		const out: { phone: string; hideTg: boolean }[] = [];
		for (const row of phoneRows) {
			const normalized = normalizePhoneNumber(row.value);
			if (!normalized || out.some((item) => item.phone === normalized)) continue;
			out.push({ phone: normalized, hideTg: row.hideTg });
		}
		return out;
	});

	const parsedPhones = $derived(validPhonePairs.map((p) => p.phone));
	const hiddenTelegramPhones = $derived(validPhonePairs.filter((p) => p.hideTg).map((p) => p.phone));

	const parsedTelegrams = $derived([
		...new Set(telegramRows.map((v) => normalizeTelegramHandle(v)).filter((v): v is string => Boolean(v)))
	]);

	function splitRows<T>(rows: T[], idx: number, raw: string, toRow: (v: string, i: number) => T, max: number): T[] | null {
		if (!/[,;\n]/.test(raw)) return null;
		const parts = raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
		if (parts.length <= 1) return null;
		return [...rows.slice(0, idx), ...parts.map(toRow), ...rows.slice(idx + 1)].slice(0, max);
	}

	function handlePhoneInput(idx: number, raw: string) {
		const next = splitRows(phoneRows, idx, raw, (v, i) => ({ value: v, hideTg: i === 0 ? phoneRows[idx].hideTg : false }), MAX_CONTACT_PHONES);
		if (next) phoneRows = next;
		else phoneRows[idx].value = raw;
	}

	function removePhoneRow(idx: number) {
		phoneRows = phoneRows.length > 1 ? phoneRows.filter((_, i) => i !== idx) : [{ value: '', hideTg: false }];
	}

	function handleTelegramInput(idx: number, raw: string) {
		const next = splitRows(telegramRows, idx, raw, (v) => v, MAX_CONTACT_TELEGRAMS);
		if (next) telegramRows = next;
		else telegramRows[idx] = raw;
	}

	function removeTelegramRow(idx: number) {
		telegramRows = telegramRows.length > 1 ? telegramRows.filter((_, i) => i !== idx) : [''];
	}

	function handleGraduateChange(nextId: string) {
		graduateId = nextId;
		const grad = nextId ? BY_ID.get(nextId) : undefined;
		if (grad) name = grad.name;
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim()) {
			toast.error("Вкажіть ім'я випускника.");
			return;
		}
		if (parsedPhones.length === 0 && parsedTelegrams.length === 0 && !note.trim()) {
			toast.error('Вкажіть хоча б телефон, Telegram або примітку.');
			return;
		}

		saving = true;
		try {
			await graduateContactsService.save({
				existingId: initial?.id,
				graduateId: graduateId || undefined,
				name: name.trim(),
				phones: parsedPhones,
				hiddenTelegramPhones,
				telegrams: parsedTelegrams,
				note: note.trim(),
				source: initial?.source ?? 'manual'
			});
			toast.success('Контакт збережено');
			await onSaved();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Не вдалося зберегти контакт.');
		} finally {
			saving = false;
		}
	}
</script>

<form class="cform" onsubmit={handleSubmit} data-testid="admin-contact-edit-form">
	<div class="cform__head">
		<div>
			<h2>{initial ? 'Редагувати контакт' : 'Новий контакт випускника'}</h2>
			<p class="cform__sub">Зберігається лише в захищеній колекції Firebase для дозволених адмінів</p>
		</div>
		<button
			type="button"
			class="close-btn cform__close"
			onclick={onCancel}
			aria-label={$t('common.close')}
			title={$t('common.close')}
			data-testid="admin-contact-form-close-btn"
		>
			<X size={18} aria-hidden="true" />
		</button>
	</div>

	<div class="cform__grid">
		<div class="cform__field">
			<span class="cform__label">Профіль у реєстрі</span>
			<GraduatePicker value={graduateId} onchange={handleGraduateChange} />
			<span class="cform__hint">Шукайте за іменем або роком випуску; можна лишити без привʼязки</span>
		</div>

		<label class="cform__field">
			<span class="cform__label">Імʼя та прізвище</span>
			<input
				type="text"
				class="cform__input"
				bind:value={name}
				maxlength="160"
				required
				placeholder="Наприклад: Володимир Чалчинський"
			/>
			<span class="cform__hint">Підтягується з профілю автоматично, можна уточнити</span>
		</label>

		<div class="cform__field">
			<span class="cform__label"><Phone size={14} aria-hidden="true" /><span>Телефони</span></span>
			<div class="cform__rows">
				{#each phoneRows as row, idx (idx)}
					{@const normalized = normalizePhoneNumber(row.value)}
					<div class="cform__row-wrap">
						<div class="cform__row">
							<input type="tel" class="cform__input" value={row.value} oninput={(e) => handlePhoneInput(idx, e.currentTarget.value)} placeholder="093 123 45 67 або +48 500 000 000" aria-label={`Телефон ${idx + 1}`} data-testid={`admin-contact-phone-${idx}-input`} />
							<button type="button" class="cform__tg-toggle" class:is-off={row.hideTg} aria-pressed={row.hideTg} onclick={() => (row.hideTg = !row.hideTg)} title={row.hideTg ? 'Сіра кнопка t.me/+номер вимкнена (натисніть, щоб увімкнути)' : 'Увімкнено сіру пробу Telegram за номером (натисніть, якщо акаунт невірний)'} aria-label={row.hideTg ? `Увімкнути пробу Telegram для номера ${idx + 1}` : `Вимкнути пробу Telegram для номера ${idx + 1}`} data-testid={`admin-contact-phone-${idx}-tg-toggle-btn`}>
								<img src={asset('/social_media/social_media_telegram_se512.svg')} alt="" width="13" height="13" aria-hidden="true" class="cform__tg-icon" /><span aria-hidden="true">{row.hideTg ? '✕' : '?'}</span>
							</button>
							<button type="button" class="cform__rm-btn" onclick={() => removePhoneRow(idx)} aria-label={`Видалити телефон ${idx + 1}`} title="Видалити"><X size={14} aria-hidden="true" /></button>
						</div>
						{#if normalized && normalized !== row.value.trim()}
							<span class="cform__preview">{formatPhoneDisplay(normalized)}</span>
						{/if}
					</div>
				{/each}
			</div>
			{#if phoneRows.length < MAX_CONTACT_PHONES}
				<button type="button" class="btn btn-outline btn-sm cform__add-btn" onclick={() => (phoneRows = [...phoneRows, { value: '', hideTg: false }])} data-testid="admin-contact-add-phone-btn">
					<Plus size={14} aria-hidden="true" /><span>Додати телефон</span>
				</button>
			{/if}
			<span class="cform__hint">Без коду країни додається +380 · перемикач праворуч ховає сіру пробу Telegram</span>
		</div>

		<div class="cform__field">
			<span class="cform__label"><Send size={14} aria-hidden="true" /><span>Telegram</span></span>
			<div class="cform__rows">
				{#each telegramRows as tgVal, idx (idx)}
					{@const normalized = normalizeTelegramHandle(tgVal)}
					<div class="cform__row-wrap">
						<div class="cform__row">
							<input type="text" class="cform__input" value={tgVal} oninput={(e) => handleTelegramInput(idx, e.currentTarget.value)} placeholder="@username або t.me/username" aria-label={`Telegram ${idx + 1}`} data-testid={`admin-contact-telegram-${idx}-input`} />
							<button type="button" class="cform__rm-btn" onclick={() => removeTelegramRow(idx)} aria-label={`Видалити Telegram ${idx + 1}`} title="Видалити"><X size={14} aria-hidden="true" /></button>
						</div>
						{#if normalized && `@${normalized}` !== tgVal.trim()}
							<span class="cform__preview">@{normalized}</span>
						{/if}
					</div>
				{/each}
			</div>
			{#if telegramRows.length < MAX_CONTACT_TELEGRAMS}
				<button type="button" class="btn btn-outline btn-sm cform__add-btn" onclick={() => (telegramRows = [...telegramRows, ''])} data-testid="admin-contact-add-telegram-btn">
					<Plus size={14} aria-hidden="true" /><span>Додати Telegram</span>
				</button>
			{/if}
			<span class="cform__hint">Перевірений @username (відображається яскравою кнопкою)</span>
		</div>

		<label class="cform__field cform__field--full">
			<span class="cform__label-row">
				<span class="cform__label">
					<Lock size={13} aria-hidden="true" />
					<span>Примітка</span>
				</span>
				<span class="cform__counter">{note.length} / 1000</span>
			</span>
			<textarea
				rows="2"
				class="cform__input cform__textarea"
				bind:value={note}
				maxlength="1000"
				placeholder="Додатковий коментар (бачать лише авторизовані адміни)…"
			></textarea>
		</label>
	</div>

	<div class="cform__actions">
		<button type="button" class="btn btn-outline" onclick={onCancel}>{$t('common.cancel')}</button>
		<button type="submit" class="btn btn-primary" disabled={saving} data-testid="admin-contact-form-submit-btn">
			<Save size={16} aria-hidden="true" />
			<span>{saving ? 'Збереження…' : 'Зберегти контакт'}</span>
		</button>
	</div>
</form>

<style>
	.cform {
		container-type: inline-size; background: var(--bg-card); border: var(--hairline-width) solid var(--border-main);
		border-radius: 1.25rem; padding: 1.35rem 1.5rem; margin-bottom: 1.5rem;
		display: flex; flex-direction: column; gap: 1.15rem; box-shadow: 0 12px 30px rgb(0 0 0 / 0.14);
	}
	.cform__head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; padding-bottom: 0.85rem; border-bottom: var(--hairline-width) solid var(--border-main); }
	.cform__head h2 { margin: 0; font-size: 1.2rem; color: var(--text-title); }
	.cform__sub { margin: 0.2rem 0 0; font-size: 0.84rem; color: var(--text-muted); }
	.cform__close { width: 2.25rem; height: 2.25rem; flex-shrink: 0; }
	.cform__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem 1.25rem; align-items: start; }
	@container (max-width: 640px) { .cform__grid { grid-template-columns: 1fr; } }
	.cform__field { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
	.cform__field--full { grid-column: 1 / -1; }
	.cform__label-row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
	.cform__label { display: inline-flex; align-items: center; gap: 0.38rem; font-size: 0.88rem; font-weight: 600; color: var(--text-title); white-space: nowrap; }
	.cform__counter { font-size: 0.76rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
	.cform__input {
		width: 100%; min-height: 2.55rem; padding: 0.48rem 0.75rem; border-radius: 0.7rem;
		border: var(--hairline-width) solid var(--border-main); background: var(--bg-page);
		color: var(--text-main); font: inherit; font-size: 0.94rem; outline: none;
	}
	.cform__input:focus { border-color: var(--accent-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 22%, transparent); }
	.cform__textarea { min-height: 4.5rem; resize: vertical; }
	.cform__hint { font-size: 0.78rem; color: var(--text-muted); line-height: 1.3; }
	.cform__rows, .cform__row-wrap { display: flex; flex-direction: column; gap: 0.4rem; }
	.cform__row { display: flex; align-items: center; gap: 0.35rem; }
	.cform__row .cform__input { flex: 1 1 auto; min-width: 0; }
	.cform__preview { font-size: 0.76rem; font-weight: 600; color: var(--accent-text); padding-left: 0.25rem; }
	.cform__tg-toggle, .cform__rm-btn {
		display: inline-flex; align-items: center; justify-content: center; gap: 0.15rem; flex-shrink: 0;
		height: 2.55rem; min-width: 2.35rem; padding: 0 0.45rem; border-radius: 0.7rem; cursor: pointer;
		border: var(--hairline-width) solid var(--border-main); background: var(--bg-page); color: var(--text-muted); font-size: 0.75rem; font-weight: 700;
	}
	.cform__tg-icon { filter: grayscale(1); opacity: 0.72; }
	.cform__tg-toggle.is-off { opacity: 0.55; border-style: dashed; color: #ef4444; }
	.cform__tg-toggle:hover, .cform__rm-btn:hover { border-color: var(--accent-primary); color: var(--text-main); }
	.cform__add-btn { align-self: flex-start; }
	.cform__actions { display: flex; justify-content: flex-end; gap: 0.65rem; flex-wrap: wrap; padding-top: 0.25rem; }
</style>
