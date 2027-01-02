<script lang="ts">
	import type { AdminRatingsStore } from './adminStore.svelte.ts';
	import type { AdminView } from './adminView.ts';

	interface Props {
		admin: AdminRatingsStore;
		semester: 1 | 2;
		onview: (patch: Partial<AdminView>) => void;
	}
	let { admin, semester, onview }: Props = $props();

	const openConflicts = $derived(admin.conflicts.filter((c) => c.state === 'open').length);
	const pendingAssigns = $derived(admin.assignments.filter((a) => a.status === 'pending').length);
	const noPin = $derived(admin.teachers.filter((t) => t.active && !t.hasPin).length);
	const students = $derived(admin.enrollments.filter((e) => e.status === 'active').length);

	const tiles = $derived<Array<{ id: string; title: string; value: string; to: Partial<AdminView> }>>([
		{ id: 'fill', title: `Заповнено (${semester} сем.)`, value: `${admin.fillPercent(semester)}%`, to: { tab: 'stats' } },
		{ id: 'groups', title: 'Груп', value: String(admin.groups.length), to: { tab: 'groups' } },
		{ id: 'students', title: 'Учнів', value: String(students), to: { tab: 'groups' } },
		{ id: 'conflicts', title: 'Суперечності', value: String(openConflicts), to: { tab: 'conflicts' } },
		{ id: 'pending', title: 'Нові прикріплення', value: String(pendingAssigns), to: { tab: 'assignments' } },
		{ id: 'nopin', title: 'Без PIN', value: String(noPin), to: { tab: 'teachers', view: 'nopin' } },
		{ id: 'lockouts', title: 'Блокування', value: String(admin.securityEvents.filter((s) => s.type === 'lockout').length), to: { tab: 'security' } },
		{ id: 'rejected', title: 'Відхилені зміни (останні)', value: String(admin.audit.filter((a) => a.action === 'change.rejected').length), to: { tab: 'audit' } },
		{ id: 'threshold', title: 'Поріг NA', value: String(admin.yearDoc?.naThreshold ?? 4), to: { tab: 'settings' } },
		{ id: 'backup', title: 'Останній резерв', value: admin.backups[0]?.status === 'success' ? 'є' : (admin.backups[0]?.status ?? 'немає'), to: { tab: 'tools' } }
	]);
</script>

<section class="rt-stack" data-testid="ratings-admin-overview-section">
	<h2 class="rt-title">Огляд</h2>
	{#if admin.groups.length === 0}
		<div class="rt-card rt-between">
			<span>У {admin.yearId} ще немає груп. Імпортуйте списки або перенесіть їх із минулого року.</span>
			<button type="button" class="rt-btn rt-btn--primary" data-testid="ratings-admin-start-import-btn" onclick={() => onview({ tab: 'import' })}>Імпорт</button>
		</div>
	{/if}
	<div class="tiles">
		{#each tiles as tile (tile.id)}
			<button type="button" class="rt-card tile" data-testid="ratings-admin-tile-{tile.id}-btn" onclick={() => onview(tile.to)}>
				<span class="rt-muted">{tile.title}</span>
				<strong>{tile.value}</strong>
			</button>
		{/each}
	</div>
</section>

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr));
		gap: 0.75rem;
	}
	.tile {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.tile:hover {
		border-color: var(--accent-primary);
	}
	.tile strong {
		font-size: 1.5rem;
	}
</style>
