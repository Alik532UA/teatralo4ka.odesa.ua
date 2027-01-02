<script lang="ts">
	import { toast } from '#lib/controllers/toast.svelte';
	import { ratingsApi } from '../firebase/api.ts';
	import { slugFromName } from '../import/names.ts';
	import AdminStaffPicker from './AdminStaffPicker.svelte';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';

	interface Props {
		admin: AdminRatingsStore;
	}
	let { admin }: Props = $props();

	let busy = $state(false);
	let showPicker = $state(false);
	let newId = $state('');
	let newName = $state('');
	let newSubjects = $state('');

	async function addTeacher(e: Event) {
		e.preventDefault();
		const name = newName.trim();
		const id = newId.trim() || slugFromName(name);
		if (!id || !name) return;
		if (/[\\/]/.test(id) || id === '.' || id === '..' || /^__.*__$/.test(id)) {
			toast.error('ID викладача містить недопустимі символи.');
			return;
		}
		busy = true;
		try {
			await ratingsApi.adminSetTeacher({
				teacherId: id,
				create: true,
				patch: {
					displayName: name,
					shortName: name,
					subjects: newSubjects.split(',').map((s) => s.trim()).filter(Boolean),
					active: true
				}
			});
			newId = '';
			newName = '';
			newSubjects = '';
			toast.success('Викладача додано');
			await admin.refreshTeachers();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Не вдалося додати викладача.');
		} finally {
			busy = false;
		}
	}
</script>

<form class="rt-card rt-row" onsubmit={addTeacher} data-testid="ratings-admin-add-teacher-form">
	<input type="text" class="rt-input" style="max-width:260px;" placeholder="Прізвище Ім'я По батькові" aria-label="Прізвище та ім'я нового викладача" required bind:value={newName} data-testid="ratings-admin-new-tname-input" />
	<input type="text" class="rt-input" style="max-width:220px;" placeholder="Предмети (через кому)" aria-label="Предмети нового викладача" bind:value={newSubjects} data-testid="ratings-admin-new-tsubj-input" />
	<input type="text" class="rt-input" style="max-width:200px;" placeholder="ID (створиться сам)" aria-label="ID нового викладача, необовʼязково" bind:value={newId} data-testid="ratings-admin-new-tid-input" />
	<button type="submit" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-admin-add-teacher-btn">Додати</button>
	<button
		type="button"
		class="rt-btn"
		class:rt-btn--active={showPicker}
		aria-expanded={showPicker}
		data-testid="ratings-admin-pick-staff-btn"
		onclick={() => (showPicker = !showPicker)}
	>
		Вибрати з існуючих
	</button>
</form>

{#if showPicker}
	<AdminStaffPicker
		{admin}
		ondone={(message) => {
			showPicker = false;
			toast.success(message);
		}}
	/>
{/if}
