<script lang="ts">
	import type { AdminRatingsStore } from './adminStore.svelte.ts';

	interface Props {
		admin: AdminRatingsStore;
		semester: 1 | 2;
	}
	let { admin, semester }: Props = $props();

	const openConflicts = $derived(admin.conflicts.filter((c) => c.state === 'open').length);
	const pendingAssigns = $derived(admin.assignments.filter((a) => a.status === 'pending').length);
	const noPin = $derived(admin.teachers.filter((t) => t.active && !t.hasPin).length);
	const rejectedRecent = $derived(admin.audit.filter((a) => a.action === 'change.rejected').length);
	const lockouts = $derived(admin.securityEvents.filter((s) => s.type === 'lockout').length);
	const lastBackup = $derived(admin.backups[0] ?? null);
</script>

<section class="rt-stack" data-testid="ratings-admin-overview-section">
	<h2 class="rt-title">Огляд</h2>
	<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:0.75rem;">
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Заповнено ({semester} сем.)</div><strong style="font-size:1.5rem;">{admin.fillPercent(semester)}%</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Груп</div><strong style="font-size:1.5rem;">{admin.groups.length}</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Учнів</div><strong style="font-size:1.5rem;">{admin.enrollments.filter((e) => e.status === 'active').length}</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Суперечності</div><strong style="font-size:1.5rem;">{openConflicts}</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Нові прикріплення</div><strong style="font-size:1.5rem;">{pendingAssigns}</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Без PIN</div><strong style="font-size:1.5rem;">{noPin}</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Блокування</div><strong style="font-size:1.5rem;">{lockouts}</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Відхилені зміни (останні)</div><strong style="font-size:1.5rem;">{rejectedRecent}</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Поріг NA</div><strong style="font-size:1.5rem;">{String(admin.yearDoc?.naThreshold ?? 4)}</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Таблиці</div><strong style="font-size:1.25rem;">{String(admin.yearDoc?.tablesVersion ?? 'v1')}</strong></div>
		<div class="rt-card" style="margin:0;"><div class="rt-muted">Останній резерв</div><strong>{lastBackup ? lastBackup.status : 'немає'}</strong></div>
	</div>
</section>
