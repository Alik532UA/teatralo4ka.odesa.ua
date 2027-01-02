<script lang="ts">
	import type { AdminRatingsStore } from './adminStore.svelte.ts';

	interface Props {
		admin: AdminRatingsStore;
		semester: 1 | 2;
	}
	let { admin, semester }: Props = $props();

	let copied = $state<string | null>(null);
	let copyError = $state<string | null>(null);

	function cellPct(groupId: string, subjectKey: string): number {
		const list = admin.cells.filter((c) => c.groupId === groupId && c.subjectKey === subjectKey && c.kind === 'subject');
		if (list.length === 0) return -1;
		const filled = list.filter((c) => {
			const sem = semester === 1 ? c.s1 : c.s2;
			return sem?.result?.state === 'num' || sem?.result?.state === 'NA';
		}).length;
		return Math.round((filled / list.length) * 100);
	}

	function heatColor(pct: number): string {
		if (pct < 0) return 'transparent';
		if (pct === 100) return 'rgba(22, 163, 74, 0.35)';
		if (pct >= 60) return 'rgba(234, 179, 8, 0.35)';
		return 'rgba(220, 38, 38, 0.25)';
	}

	const groupSubjects = $derived(admin.subjects.filter((s) => s.kind === 'group'));

	async function copyReminder(groupId: string, groupCode: string) {
		const missing: string[] = [];
		for (const s of groupSubjects) {
			const pct = cellPct(groupId, s.key);
			if (pct >= 0 && pct < 100) missing.push(`${s.short}: ${pct}%`);
		}
		const text =
			missing.length > 0
				? `Група ${groupCode} (${semester} сем.): не завершено — ${missing.join(', ')}.`
				: `Група ${groupCode} (${semester} сем.): усе заповнено!`;
		copyError = null;
		try {
			if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
			await navigator.clipboard.writeText(text);
			copied = groupCode;
			setTimeout(() => (copied = null), 2000);
		} catch {
			copyError = 'Не вдалося скопіювати нагадування в буфер обміну.';
		}
	}
</script>

<section class="rt-stack" data-testid="ratings-admin-stats-section">
	<h2 class="rt-title">Заповнення ({semester} семестр)</h2>
	<p class="rt-muted" style="margin:0;">Зелене — 100 %, жовте — від 60 %, червоне — менше. «Скопіювати» дає готовий текст нагадування.</p>
	{#if copyError}<p class="rt-banner rt-banner--err" role="alert">{copyError}</p>{/if}
	<div class="rt-table-wrap rt-table-wrap--sticky">
		<table class="rt-table rt-table--compact">
			<thead>
				<tr>
					<th>Група</th>
					{#each groupSubjects as s (s.key)}<th>{s.short}</th>{/each}
					<th>Нагадування</th>
				</tr>
			</thead>
			<tbody>
				{#each admin.groups as g (g.id)}
					<tr>
						<td><strong>{g.code}</strong></td>
						{#each groupSubjects as s (s.key)}
							{@const pct = cellPct(g.id, s.key)}
							<td style="background:{heatColor(pct)};text-align:center;">
								{pct >= 0 ? `${pct}%` : '—'}
							</td>
						{/each}
						<td>
							<button type="button" class="rt-btn rt-btn--sm rt-nowrap" data-testid="ratings-remind-{g.code}-btn" onclick={() => copyReminder(g.id, g.code)}>
								{copied === g.code ? '✓ Скопійовано' : 'Скопіювати'}
							</button>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>
