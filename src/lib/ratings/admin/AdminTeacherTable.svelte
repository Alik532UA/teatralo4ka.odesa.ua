<script lang="ts">
	import type { AdminRatingsStore } from './adminStore.svelte.ts';

	interface Props {
		admin: AdminRatingsStore;
		pins: Record<string, string>;
		busy: boolean;
		onissue: (teacherId: string) => void;
		onunlock: (teacherId: string) => void;
		onrevoke: (teacherId: string) => void;
		onactive: (teacherId: string, active: boolean) => void;
	}
	let { admin, pins, busy, onissue, onunlock, onrevoke, onactive }: Props = $props();
</script>

<div class="rt-table-wrap">
	<table class="rt-table">
		<thead><tr><th>Ім'я</th><th>Предмети</th><th>Вхід</th><th>PIN</th><th>Дії</th></tr></thead>
		<tbody>
			{#each admin.teachers as t (t.id)}
				<tr>
					<td><strong>{t.displayName}</strong><div class="rt-muted">{t.id}</div></td>
					<td>{t.subjects.map((k) => admin.subjectTitle(k)).join(', ') || '—'}</td>
					<td>
						{#if !t.active}<span class="rt-badge rt-badge--err">відключено</span>
						{:else if t.hasPin}<span class="rt-badge rt-badge--ok">може входити</span>
						{:else}<span class="rt-badge rt-badge--warn">без PIN</span>{/if}
						{#if t.profileNeedsFix}<span class="rt-badge rt-badge--warn">уточнити</span>{/if}
					</td>
					<td data-testid="ratings-admin-row-pin-{t.id}-text">
						{#if pins[t.id]}<code class="rt-pin-code">{pins[t.id]}</code>
						{:else if t.hasPin}<span class="rt-muted">старий, не видно</span>
						{:else}—{/if}
					</td>
					<td>
						<div class="rt-row">
							<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-admin-issue-{t.id}-btn" onclick={() => onissue(t.id)}>
								{t.hasPin ? 'Новий PIN' : 'Видати PIN'}
							</button>
							<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-admin-unlock-{t.id}-btn" onclick={() => onunlock(t.id)}>Розблок.</button>
							<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-admin-revoke-{t.id}-btn" onclick={() => onrevoke(t.id)}>Вийти скрізь</button>
							<button type="button" class="rt-btn rt-btn--danger" disabled={busy} data-testid="ratings-admin-toggle-active-{t.id}-btn" onclick={() => onactive(t.id, !t.active)}>
								{t.active ? 'Відключити' : 'Активувати'}
							</button>
						</div>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.rt-pin-code {
		font-size: 1.15rem;
		letter-spacing: 0.12em;
		user-select: all;
	}
</style>
