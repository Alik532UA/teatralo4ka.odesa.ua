<script lang="ts">
	import { Save } from '@lucide/svelte';
	import { t } from 'svelte-i18n';
	import ContactActionChips from '#lib/components/ContactActionChips.svelte';
	import { authService } from '#lib/controllers/auth.svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { graduateContactsService } from '#lib/services/graduateContacts.svelte';
	import { canViewGraduateContacts } from '#lib/services/userProfile';
	import { parseContactText } from '#lib/utils/contactLinks';

	interface Props {
		contact: string;
		name: string;
		graduateId?: string;
		onCopy: (text: string, label: string) => void;
	}

	let { contact, name, graduateId, onCopy }: Props = $props();

	const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';
	const canSaveContact = $derived(canViewGraduateContacts(authService.profile, PROJECT_ID));
	const parsed = $derived(parseContactText(contact));
	let saving = $state(false);

	async function saveToContacts() {
		if (parsed.phones.length === 0 && parsed.telegrams.length === 0) return;
		saving = true;
		try {
			await graduateContactsService.mergeAndSave({
				graduateId: graduateId || undefined,
				name,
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
	{#if parsed.phones.length > 0 || parsed.telegrams.length > 0}
		<div class="subs-contact-chips">
			<ContactActionChips
				phones={parsed.phones}
				telegrams={parsed.telegrams}
				testIdPrefix="admin-sub-contact"
				onCopy={() => onCopy(contact, $t('admin.contacts.copied'))}
			/>
			{#if canSaveContact}
				<button type="button" class="btn btn-primary btn-sm" disabled={saving} onclick={saveToContacts}>
					<Save size={13} aria-hidden="true" />
					<span>{saving ? $t('admin.contacts.saving') : $t('admin.contacts.saveToContacts')}</span>
				</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.subs-contact-wrap { display: flex; flex-direction: column; gap: 0.45rem; }
	.subs-contact-chips { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
</style>
