<script lang="ts">
	import { Check, Save } from '@lucide/svelte';
	import { t } from 'svelte-i18n';
	import ContactActionChips from '#lib/components/ContactActionChips.svelte';
	import { authService } from '#lib/controllers/auth.svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { graduateContactsService } from '#lib/services/graduateContacts.svelte';
	import { canViewGraduateContacts } from '#lib/services/userProfile';
	import { parseContactText } from '#lib/utils/contactLinks';
	import { matchContact } from '#lib/utils/contactMatch';

	interface Props {
		contact: string;
		name: string;
		graduateId?: string;
		/** Людина, знайдена на сайті, — щоб упізнати її запис у базі. */
		personId?: string;
		onCopy: (text: string, label: string) => void;
	}

	let { contact, name, graduateId, personId, onCopy }: Props = $props();

	const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';
	const canSaveContact = $derived(canViewGraduateContacts(authService.profile, PROJECT_ID));
	const parsed = $derived(parseContactText(contact));
	const hasChannels = $derived(parsed.phones.length > 0 || parsed.telegrams.length > 0);
	let saving = $state(false);
	/** Поки база не прочитана, кнопка неактивна: інакше вона встигне створити дубль. */
	let checked = $state(false);

	$effect(() => {
		if (canSaveContact && hasChannels) void graduateContactsService.loadAll().then(() => (checked = true));
	});

	const match = $derived(
		matchContact(graduateContactsService.known, {
			phones: parsed.phones,
			telegrams: parsed.telegrams,
			name,
			personId: graduateId || personId
		})
	);

	async function saveToContacts() {
		if (!hasChannels) return;
		saving = true;
		// Доповнюємо знайдений запис цієї людини, а не заводимо поруч другий.
		const mine = match.state === 'partial' ? match.contact : undefined;
		try {
			await graduateContactsService.mergeAndSave({
				existingId: mine?.id,
				graduateId: mine?.graduateId || graduateId || undefined,
				entityType: mine?.entityType,
				entityId: mine?.entityId,
				name: mine?.name ?? name,
				phones: parsed.phones,
				telegrams: parsed.telegrams,
				note: parsed.note,
				source: 'submission'
			});
			toast.success($t('admin.contacts.savedToContacts'));
		} catch (e) {
			toast.error(e instanceof Error ? e.message : $t('admin.contacts.saveToContactsError'));
		} finally {
			saving = false;
		}
	}
</script>

<div class="subs-contact-wrap">
	<span>{contact}</span>
	{#if hasChannels}
		<div class="subs-contact-chips">
			<ContactActionChips
				phones={parsed.phones}
				telegrams={parsed.telegrams}
				testIdPrefix="admin-sub-contact"
				onCopy={() => onCopy(contact, $t('admin.contacts.copied'))}
			/>
			{#if canSaveContact && match.state === 'saved'}
				<span class="subs-contact-saved" data-testid="admin-sub-contact-saved-status">
					<Check size={14} aria-hidden="true" />
					{$t('admin.contacts.alreadySaved')}
				</span>
			{:else if canSaveContact}
				<button type="button" class="btn btn-primary btn-sm" disabled={saving || !checked} onclick={saveToContacts}>
					<Save size={13} aria-hidden="true" />
					<span>
						{saving
							? $t('admin.contacts.saving')
							: match.state === 'partial'
								? $t('admin.contacts.completeContact')
								: $t('admin.contacts.saveToContacts')}
					</span>
				</button>
				{#if match.state === 'other'}
					<span class="subs-contact-other">
						{$t('admin.contacts.alreadyOfOther', { values: { name: match.contact.name } })}
					</span>
				{/if}
			{/if}
		</div>
	{/if}
</div>

<style>
	.subs-contact-wrap { display: flex; flex-direction: column; gap: 0.45rem; }
	.subs-contact-chips { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
	.subs-contact-saved { display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.82rem; font-weight: 700; color: var(--status-success); }
	.subs-contact-other { font-size: 0.82rem; color: var(--color-muted-text); }
</style>
