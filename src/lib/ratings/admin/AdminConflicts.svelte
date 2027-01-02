<script lang="ts">
	import { ratingsApi } from '../firebase/api.ts';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';
	import type { AdminView } from './adminView.ts';
	import { label } from './labels.ts';

	interface Props {
		admin: AdminRatingsStore;
		view: AdminView;
		onview: (patch: Partial<AdminView>) => void;
	}
	let { admin, view, onview }: Props = $props();

	const filter = $derived(view.view === 'resolved' ? 'resolved' : 'open');
	let noteById = $state<Record<string, string>>({});
	let busy = $state(false);
	let errorMsg = $state<string | null>(null);

	const rows = $derived(admin.conflicts.filter((c) => c.state === filter));

	async function resolve(conflictId: string, decision: 'keepActive' | 'both' | 'replace' | 'reject', targetTeacherId?: string) {
		busy = true;
		errorMsg = null;
		try {
			await ratingsApi.adminResolveConflict({
				conflictId,
				decision,
				targetTeacherId,
				note: noteById[conflictId] ?? ''
			});
			await admin.loadAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося вирішити суперечність.';
		} finally {
			busy = false;
		}
	}
</script>

<section class="rt-stack" data-testid="ratings-admin-conflicts-section">
	<div class="rt-between">
		<h2 class="rt-title">Суперечності (слоти)</h2>
		<div class="rt-row">
			<button type="button" class="rt-btn" class:rt-btn--active={filter === 'open'} data-testid="ratings-conflicts-open-btn" onclick={() => onview({ view: null })}>Відкриті</button>
			<button type="button" class="rt-btn" class:rt-btn--active={filter === 'resolved'} data-testid="ratings-conflicts-resolved-btn" onclick={() => onview({ view: 'resolved' })}>Закриті</button>
		</div>
	</div>

	{#if errorMsg}<p class="rt-banner rt-banner--err" role="alert">{errorMsg}</p>{/if}

	{#if rows.length === 0}
		<p class="rt-muted">Немає {filter === 'open' ? 'відкритих' : 'закритих'} суперечностей.</p>
	{:else}
		{#each rows as c (c.id)}
			<div class="rt-card rt-stack" data-testid="ratings-conflict-card-{c.id}">
				<div class="rt-between">
					<strong>{admin.groupCode(c.groupId)} · {admin.studentName(c.studentId)} · {admin.subjectTitle(c.slot)}</strong>
					<span class="rt-badge" class:rt-badge--warn={c.state === 'open'} class:rt-badge--ok={c.state === 'resolved'}>{label(c.state)}</span>
				</div>
				<div class="rt-stack">
					{#each c.claimants as cl (cl.cellId)}
						<div class="rt-between">
							<span>{cl.name} <span class="rt-badge">{label(cl.state)}</span></span>
							{#if c.state === 'open'}
								<div class="rt-row">
									<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-cf-replace-{cl.teacherId}-btn" onclick={() => resolve(c.id, 'replace', cl.teacherId)}>Зробити активним</button>
									<button type="button" class="rt-btn rt-btn--danger" disabled={busy} data-testid="ratings-cf-reject-{cl.teacherId}-btn" onclick={() => resolve(c.id, 'reject', cl.teacherId)}>Відхилити</button>
								</div>
							{/if}
						</div>
					{/each}
				</div>
				{#if c.state === 'open'}
					<input type="text" class="rt-input" placeholder="Примітка (рішення завуча/адміністрації)" bind:value={noteById[c.id]} data-testid="ratings-cf-note-{c.id}-input" />
					<div class="rt-row">
						<button type="button" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-cf-keep-{c.id}-btn" onclick={() => resolve(c.id, 'keepActive')}>Лишити поточного</button>
						<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-cf-both-{c.id}-btn" onclick={() => resolve(c.id, 'both')}>Визнати кілька предметів</button>
					</div>
				{:else if c.resolution}
					<p class="rt-muted" style="margin:0;">Рішення: {label(c.resolution.decision)} — {c.resolution.note || 'без примітки'}</p>
				{/if}
			</div>
		{/each}
	{/if}
</section>
