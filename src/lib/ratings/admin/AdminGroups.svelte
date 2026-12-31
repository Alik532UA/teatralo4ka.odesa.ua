<script lang="ts">
	import { ratingsApi } from '../firebase/api.ts';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';

	interface Props {
		admin: AdminRatingsStore;
	}
	let { admin }: Props = $props();

	let selectedGroupId = $state('');
	let newCode = $state('');
	let newKind = $state<'E' | 'T'>('T');
	let stuLast = $state('');
	let stuFirst = $state('');
	let busy = $state(false);
	let errorMsg = $state<string | null>(null);

	const activeGroup = $derived(admin.groups.find((g) => g.id === selectedGroupId) ?? admin.groups[0] ?? null);
	const groupStudents = $derived(
		activeGroup
			? admin.enrollments.filter((e) => e.groupId === activeGroup.id).sort((a, b) => a.no - b.no)
			: []
	);

	async function createGroup(e: Event) {
		e.preventDefault();
		if (!newCode.trim()) return;
		busy = true;
		errorMsg = null;
		try {
			const code = newCode.trim();
			if (/[\\/]/.test(code)) {
				errorMsg = 'Код групи не може містити символи / або \\.';
				return;
			}
			const id = `${admin.yearId}_${code}`;
			await ratingsApi.adminManageGroup({
				group: {
					id,
					yearId: admin.yearId,
					code,
					department: newKind,
					kind: newKind,
					masterTeacherIds: [],
					subjects: [{ key: 'acting', lessonsPerWeek: 2, order: 10 }],
					slots: { indSpeech: true, elective: true },
					studentCount: 0,
					readers: []
				}
			});
			newCode = '';
			await admin.loadAll();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : 'Не вдалося створити групу.';
		} finally {
			busy = false;
		}
	}

	async function addStudent(e: Event) {
		e.preventDefault();
		if (!activeGroup || !stuLast.trim() || !stuFirst.trim()) return;
		busy = true;
		errorMsg = null;
		try {
			const studentId = `s_${Date.now().toString(36)}`;
			await ratingsApi.adminManageStudent({
				yearId: admin.yearId,
				groupId: activeGroup.id,
				studentId,
				last: stuLast.trim(),
				first: stuFirst.trim(),
				no: groupStudents.length + 1,
				status: 'active'
			});
			await ratingsApi.adminManageGroup({ group: { id: activeGroup.id, subjects: activeGroup.subjects }, generateCells: true });
			stuLast = '';
			stuFirst = '';
			await admin.loadAll();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : 'Не вдалося додати учня.';
		} finally {
			busy = false;
		}
	}
</script>

<section class="rt-stack" data-testid="ratings-admin-groups-section">
	<h2 class="rt-title">Групи й учні</h2>
	{#if errorMsg}<p class="rt-banner rt-banner--err" role="alert">{errorMsg}</p>{/if}

	<form class="rt-card rt-row" onsubmit={createGroup}>
		<input type="text" class="rt-input" style="max-width:140px;" placeholder="Код (напр. 3Т-5)" bind:value={newCode} data-testid="ratings-admin-new-gcode-input" />
		<select class="rt-select" style="max-width:120px;" bind:value={newKind} data-testid="ratings-admin-new-gkind-select">
			<option value="T">T</option>
			<option value="E">E</option>
		</select>
		<button type="submit" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-admin-create-group-btn">Створити групу</button>
	</form>

	<div class="rt-row">
		{#each admin.groups as g (g.id)}
			<button
				type="button"
				class="rt-btn"
				class:rt-btn--active={activeGroup?.id === g.id}
				data-testid="ratings-admin-group-{g.code}-btn"
				onclick={() => (selectedGroupId = g.id)}
			>
				{g.code} ({g.kind})
			</button>
		{/each}
	</div>

	{#if activeGroup}
		<div class="rt-card rt-stack">
			<strong>{activeGroup.code} — майстер: {activeGroup.masterTeacherIds.map((id) => admin.teacherName(id)).join(', ') || 'не призначено'}</strong>
			<form class="rt-row" onsubmit={addStudent}>
				<input type="text" class="rt-input" style="max-width:180px;" placeholder="Прізвище" bind:value={stuLast} data-testid="ratings-admin-new-slast-input" />
				<input type="text" class="rt-input" style="max-width:180px;" placeholder="Ім'я" bind:value={stuFirst} data-testid="ratings-admin-new-sfirst-input" />
				<button type="submit" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-admin-add-student-btn">Додати учня</button>
			</form>
			<div class="rt-table-wrap">
				<table class="rt-table">
					<thead><tr><th>№</th><th>Учень</th><th>Статус</th></tr></thead>
					<tbody>
						{#each groupStudents as s (s.studentId)}
							<tr><td>{s.no}</td><td>{s.displayName}</td><td>{s.status}</td></tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{/if}
</section>
