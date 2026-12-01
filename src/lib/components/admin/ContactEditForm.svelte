<script lang="ts">
	import { Lock, Save, X } from 'lucide-svelte';
	import { t } from 'svelte-i18n';
	import { fade, fly } from 'svelte/transition';
	import { getGraduateById } from '$lib/data/graduateLookup';
	import {
		MAX_CONTACT_NOTE_LENGTH,
		MAX_CONTACT_PHONES,
		MAX_CONTACT_TELEGRAMS,
		type GraduateContact
	} from '$lib/schemas/graduateContacts';
	import { graduateContactsService } from '$lib/services/graduateContacts.svelte';
	import { toast } from '$lib/controllers/toast.svelte';
	import { normalizePhoneNumber, normalizeTelegramHandle } from '$lib/utils/contactLinks';
	import { focusTrap } from '$lib/utils/focusTrap';
	import { portalToBody } from '$lib/utils/portalToBody';
	import ContactFormChannels, { type PhoneRow, type TelegramRow } from './ContactFormChannels.svelte';
	import GraduatePicker from './GraduatePicker.svelte';

	interface Props {
		initial: GraduateContact | null;
		onSaved: () => Promise<void> | void;
		onCancel: () => void;
	}

	let { initial, onSaved, onCancel }: Props = $props();
	const titleId = $props.id();

	let rowSeq = 1;
	const newPhoneRow = (value = '', hideTg = false): PhoneRow => ({ id: rowSeq++, value, hideTg });
	const newTelegramRow = (value = ''): TelegramRow => ({ id: rowSeq++, value });

	let graduateId = $state('');
	let name = $state('');
	let phoneRows = $state<PhoneRow[]>([newPhoneRow()]);
	let telegramRows = $state<TelegramRow[]>([newTelegramRow()]);
	let note = $state('');
	let saving = $state(false);

	$effect(() => {
		const hiddenSet = new Set(initial?.hiddenTelegramPhones ?? []);
		graduateId = initial?.graduateId ?? '';
		name = initial?.name ?? '';
		phoneRows = initial?.phones.length
			? initial.phones.map((p) => newPhoneRow(p, hiddenSet.has(p)))
			: [newPhoneRow()];
		telegramRows = initial?.telegrams.length
			? initial.telegrams.map((tg) => newTelegramRow(`@${tg}`))
			: [newTelegramRow()];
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
		...new Set(
			telegramRows.map((row) => normalizeTelegramHandle(row.value)).filter((v): v is string => Boolean(v))
		)
	]);

	function splitRows<T>(rows: T[], idx: number, raw: string, toRow: (v: string, i: number) => T, max: number): T[] | null {
		if (!/[,;\n]/.test(raw)) return null;
		const parts = raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
		if (parts.length <= 1) return null;
		return [...rows.slice(0, idx), ...parts.map(toRow), ...rows.slice(idx + 1)].slice(0, max);
	}

	function handlePhoneInput(idx: number, raw: string) {
		const next = splitRows(
			phoneRows,
			idx,
			raw,
			(v, i) => newPhoneRow(v, i === 0 ? phoneRows[idx].hideTg : false),
			MAX_CONTACT_PHONES
		);
		if (next) phoneRows = next;
		else phoneRows[idx].value = raw;
	}

	function removePhoneRow(idx: number) {
		phoneRows = phoneRows.length > 1 ? phoneRows.filter((_, i) => i !== idx) : [newPhoneRow()];
	}

	function handleTelegramInput(idx: number, raw: string) {
		const next = splitRows(telegramRows, idx, raw, (v) => newTelegramRow(v), MAX_CONTACT_TELEGRAMS);
		if (next) telegramRows = next;
		else telegramRows[idx].value = raw;
	}

	function removeTelegramRow(idx: number) {
		telegramRows = telegramRows.length > 1 ? telegramRows.filter((_, i) => i !== idx) : [newTelegramRow()];
	}

	function handleGraduateChange(nextId: string) {
		graduateId = nextId;
		const grad = getGraduateById(nextId);
		if (grad) name = grad.name;
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim()) {
			toast.error($t('admin.contacts.formNameRequired'));
			return;
		}
		if (parsedPhones.length === 0 && parsedTelegrams.length === 0 && !note.trim()) {
			toast.error($t('admin.contacts.formAtLeastOne'));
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
			toast.success($t('admin.contacts.formSaved'));
			await onSaved();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : $t('admin.contacts.formSaveError'));
		} finally {
			saving = false;
		}
	}
	function handleWindowKeydown(e: KeyboardEvent) {
		if (e.key !== 'Escape') return;
		if (e.target instanceof HTMLElement && e.target.getAttribute('aria-expanded') === 'true') return;
		onCancel();
	}
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div
	class="cform-overlay"
	{@attach portalToBody()}
	transition:fade={{ duration: 160 }}
	role="presentation"
	onclick={(e) => {
		if (e.target === e.currentTarget) onCancel();
	}}
>
	<div
		class="cform-dialog"
		role="dialog"
		aria-modal="true"
		aria-labelledby={titleId}
		{@attach focusTrap()}
		transition:fly={{ y: 20, duration: 200 }}
	>
		<form class="cform" onsubmit={handleSubmit} data-testid="admin-contact-edit-form">
			<div class="cform__head">
				<div>
					<h2 id={titleId}>{initial ? $t('admin.contacts.formEditTitle') : $t('admin.contacts.formNewTitle')}</h2>
					<p class="cform__sub">{$t('admin.contacts.formSubtitle')}</p>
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
					<span class="cform__label">{$t('admin.contacts.formRegistryLabel')}</span>
					<GraduatePicker value={graduateId} onchange={handleGraduateChange} />
					<span class="cform__hint">{$t('admin.contacts.formRegistryHint')}</span>
				</div>

				<label class="cform__field">
					<span class="cform__label">{$t('admin.contacts.formNameLabel')}</span>
					<input
						type="text"
						class="cform__input"
						bind:value={name}
						maxlength="160"
						required
						placeholder={$t('admin.contacts.formNamePlaceholder')}
					/>
					<span class="cform__hint">{$t('admin.contacts.formNameHint')}</span>
				</label>

				<ContactFormChannels
					{phoneRows}
					{telegramRows}
					onAddPhone={() => (phoneRows = [...phoneRows, newPhoneRow()])}
					onAddTelegram={() => (telegramRows = [...telegramRows, newTelegramRow()])}
					onPhoneInput={handlePhoneInput}
					onRemovePhone={removePhoneRow}
					onTogglePhoneTg={(idx) => (phoneRows[idx].hideTg = !phoneRows[idx].hideTg)}
					onTelegramInput={handleTelegramInput}
					onRemoveTelegram={removeTelegramRow}
				/>

				<label class="cform__field cform__field--full">
					<span class="cform__label-row">
						<span class="cform__label">
							<Lock size={13} aria-hidden="true" />
							<span>{$t('admin.contacts.formNoteLabel')}</span>
						</span>
						<span class="cform__counter">{note.length} / {MAX_CONTACT_NOTE_LENGTH}</span>
					</span>
					<textarea
						rows="2"
						class="cform__input cform__textarea"
						bind:value={note}
						maxlength={MAX_CONTACT_NOTE_LENGTH}
						placeholder={$t('admin.contacts.formNotePlaceholder')}
					></textarea>
				</label>
			</div>

			<div class="cform__actions">
				<button type="button" class="btn btn-outline" onclick={onCancel}>{$t('common.cancel')}</button>
				<button type="submit" class="btn btn-primary" disabled={saving} data-testid="admin-contact-form-submit-btn">
					<Save size={16} aria-hidden="true" />
					<span>{saving ? $t('admin.contacts.saving') : $t('admin.contacts.formSaveBtn')}</span>
				</button>
			</div>
		</form>
	</div>
</div>

<style>
	.cform-overlay {
		position: fixed;
		inset: 0;
		z-index: 9000;
		overflow-y: auto;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1.5rem 1rem;
		background: rgb(0 0 0 / 0.55);
		backdrop-filter: blur(4px);
		-webkit-backdrop-filter: blur(4px);
	}
	.cform-dialog {
		width: 100%;
		max-width: 720px;
		margin: auto;
	}
	.cform {
		container-type: inline-size; background: var(--bg-card); border: var(--hairline-width) solid var(--border-main);
		border-radius: 1.25rem; padding: 1.35rem 1.5rem; margin: 0;
		display: flex; flex-direction: column; gap: 1.15rem; box-shadow: 0 20px 50px rgb(0 0 0 / 0.32);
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
	.cform__actions { display: flex; justify-content: flex-end; gap: 0.65rem; flex-wrap: wrap; padding-top: 0.25rem; }
</style>
