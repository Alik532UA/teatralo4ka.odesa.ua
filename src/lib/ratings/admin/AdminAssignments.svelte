<script lang="ts">
	import { ratingsApi } from '../firebase/api.ts';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';
	import { label } from './labels.ts';

	interface Props {
		admin: AdminRatingsStore;
	}
	let { admin }: Props = $props();
	let busy = $state(false);
	let errorMsg = $state<string | null>(null);

	let search = $state('');

	const subjectName = (key: string) => admin.subjectTitle(key.replace(/^slot:/, ''));
	const rows = $derived.by(() => {
		const needle = search.trim().toLocaleLowerCase('uk');
		return admin.assignments.filter((a) =>
			`${admin.groupCode(a.groupId)} ${subjectName(a.subjectKey)} ${admin.teacherName(a.teacherId)}`.toLocaleLowerCase('uk').includes(needle)
		);
	});

	const pending = $derived(admin.assignments.filter((a) => a.status === 'pending'));

	const duplicates = $derived.by(() => {
		const map = new Map<string, number>();
		for (const a of admin.assignments) {
			if (a.status === 'rejected' || a.kind !== 'subject') continue;
			const k = `${a.groupId}|${a.subjectKey}`;
			map.set(k, (map.get(k) ?? 0) + 1);
		}
		return new Set([...map.entries()].filter(([, n]) => n > 1).map(([k]) => k));
	});

	async function setStatus(teacherId: string, groupId: string, subjectKey: string, status: 'active' | 'rejected') {
		busy = true;
		errorMsg = null;
		try {
			await ratingsApi.adminSetAssignment({ teacherId, groupId, yearId: admin.yearId, subjectKey, status });
			await admin.loadAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося оновити призначення.';
		} finally {
			busy = false;
		}
	}
</script>

<section class="rt-stack" data-testid="ratings-admin-assignments-section">
	<h2 class="rt-title">Призначення</h2>
	{#if errorMsg}<p class="rt-banner rt-banner--err" role="alert">{errorMsg}</p>{/if}

	{#if pending.length > 0}
		<div class="rt-card rt-banner--warn rt-stack">
			<strong>Нові прикріплення на перегляд ({pending.length})</strong>
			{#each pending as a (a.id)}
				<div class="rt-between">
					<span>{admin.teacherName(a.teacherId)} → {admin.groupCode(a.groupId)} · {admin.subjectTitle(a.subjectKey.replace(/^slot:/, ''))}</span>
					<div class="rt-row">
						<button type="button" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-asg-ok-{a.id}-btn" onclick={() => setStatus(a.teacherId, a.groupId, a.subjectKey, 'active')}>Підтвердити</button>
						<button type="button" class="rt-btn rt-btn--danger" disabled={busy} data-testid="ratings-asg-rej-{a.id}-btn" onclick={() => setStatus(a.teacherId, a.groupId, a.subjectKey, 'rejected')}>Відхилити</button>
					</div>
				</div>
			{/each}
		</div>
	{/if}

	<input type="search" class="rt-input" style="max-width:320px;" placeholder="Пошук: група, предмет, викладач" aria-label="Пошук призначень" bind:value={search} data-testid="ratings-admin-assignment-search-input" />

	<div class="rt-table-wrap rt-table-wrap--sticky">
		<table class="rt-table rt-table--compact">
			<thead><tr><th>Група</th><th>Предмет</th><th>Викладач</th><th>Статус</th></tr></thead>
			<tbody>
				{#each rows as a (a.id)}
					<tr>
						<td>{admin.groupCode(a.groupId)}</td>
						<td>
							{admin.subjectTitle(a.subjectKey.replace(/^slot:/, ''))}
							{#if duplicates.has(`${a.groupId}|${a.subjectKey}`)}
								<span class="rt-badge rt-badge--warn">двоє</span>
							{/if}
						</td>
						<td>{admin.teacherName(a.teacherId)}</td>
						<td><span class="rt-badge">{label(a.status)}</span></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>
