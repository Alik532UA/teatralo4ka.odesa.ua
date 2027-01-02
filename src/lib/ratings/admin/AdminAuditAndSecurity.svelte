<script lang="ts">
	import type { AdminRatingsStore } from './adminStore.svelte.ts';
	import { label } from './labels.ts';

	interface Props {
		admin: AdminRatingsStore;
		mode: 'audit' | 'security';
	}
	let { admin, mode }: Props = $props();

	let actionFilter = $state('');

	const filteredAudit = $derived(
		admin.audit.filter((a) => `${a.action} ${label(a.action)}`.includes(actionFilter.trim()))
	);

	function fmtActor(actorType: string, actorId: string): string {
		if (actorType === 'admin') return 'адміністратор';
		if (actorType === 'system') return 'система';
		if (actorId === 'unknown') return 'невідомий';
		return admin.teacherName(actorId);
	}

	function fmtTime(raw: unknown): string {
		if (raw && typeof raw === 'object' && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
			return (raw as { toDate: () => Date }).toDate().toLocaleString('uk-UA');
		}
		return '—';
	}
</script>

{#if mode === 'audit'}
	<section class="rt-stack" data-testid="ratings-admin-audit-section">
		<div class="rt-between">
			<h2 class="rt-title">Журнал змін</h2>
			<input type="search" class="rt-input" style="max-width:240px;" placeholder="Фільтр за дією" aria-label="Фільтр журналу за дією" bind:value={actionFilter} data-testid="ratings-audit-filter-input" />
		</div>
		<div class="rt-table-wrap">
			<table class="rt-table">
				<thead><tr><th>Час</th><th>Хто</th><th>Дія</th><th>Група / Деталі</th></tr></thead>
				<tbody>
					{#each filteredAudit as a (a.id)}
						<tr>
							<td>{fmtTime(a.at)}</td>
							<td>{fmtActor(a.actorType, a.actorId)}</td>
							<td title={a.action}>{label(a.action)}</td>
							<td class="rt-muted">{a.groupId ? admin.groupCode(a.groupId) : ''} {a.after ? JSON.stringify(a.after).slice(0, 100) : ''}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{:else}
	<section class="rt-stack" data-testid="ratings-admin-security-section">
		<h2 class="rt-title">Події безпеки</h2>
		{#if admin.securityEvents.length === 0}
			<p class="rt-muted">Подій безпеки не зафіксовано.</p>
		{:else}
			<div class="rt-table-wrap">
				<table class="rt-table">
					<thead><tr><th>Час</th><th>Тип</th><th>Викладач</th><th>Кількість</th></tr></thead>
					<tbody>
						{#each admin.securityEvents as ev (ev.id)}
							<tr>
								<td>{fmtTime(ev.at)}</td>
								<td><span class="rt-badge rt-badge--err">{label(ev.type)}</span></td>
								<td>{ev.teacherId ? admin.teacherName(ev.teacherId) : '—'}</td>
								<td>{ev.count}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
{/if}
