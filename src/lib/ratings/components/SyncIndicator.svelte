<script lang="ts">
	import type { SyncController } from '../state/sync.svelte.ts';

	interface Props {
		sync: SyncController;
	}
	let { sync }: Props = $props();
</script>

<div class="rt-sync-bar" aria-live="polite" data-testid="ratings-sync-status">
	{#if sync.statusKind === 'saved'}
		<span class="rt-badge rt-badge--ok">✓ {sync.statusLabel}</span>
	{:else if sync.statusKind === 'saving'}
		<span class="rt-badge rt-badge--warn">☁ {sync.statusLabel}</span>
	{:else if sync.statusKind === 'offline'}
		<span class="rt-badge rt-badge--warn">⚠ {sync.statusLabel}</span>
	{:else}
		<span class="rt-badge rt-badge--err">⚠ {sync.statusLabel}</span>
	{/if}
</div>

{#if sync.rejectedRecords.length > 0}
	<div class="rt-banner rt-banner--err" role="alert" data-testid="ratings-rejected-banner">
		<div class="rt-between">
			<strong>{sync.rejectedRecords.length} змін не збережено сервером.</strong>
			<div class="rt-row">
				{#each sync.rejectedRecords.slice(0, 3) as rec (rec.key)}
					<button
						type="button"
						class="rt-btn"
						data-testid="ratings-retry-btn-{rec.field}"
						onclick={() => sync.retry(rec.key)}
					>
						Повторити ({rec.field})
					</button>
					<button
						type="button"
						class="rt-btn rt-btn--ghost"
						data-testid="ratings-discard-btn-{rec.field}"
						onclick={() => sync.discard(rec.key)}
					>
						Відкотити
					</button>
				{/each}
			</div>
		</div>
		<p class="rt-muted" style="margin:0.35rem 0 0;">
			Причина: {sync.rejectedRecords[0].reason === 'frozen' ? 'семестр заморожено' : 'немає доступу або неприпустиме значення'}.
		</p>
	</div>
{/if}

{#if sync.foreignRecords.length > 0}
	<div class="rt-banner rt-banner--warn" data-testid="ratings-foreign-banner">
		<div class="rt-between">
			<span>На пристрої є {sync.foreignRecords.length} незбережених змін іншого викладача. Вони не відправлятимуться під вашим входом.</span>
			<button
				type="button"
				class="rt-btn rt-btn--danger"
				data-testid="ratings-clear-foreign-btn"
				onclick={async () => {
					const snapshot = [...sync.foreignRecords];
					for (const r of snapshot) await sync.discard(r.key);
				}}
			>
				Видалити чужі
			</button>
		</div>
	</div>
{/if}
