<script lang="ts">
	interface Props {
		cards: Array<{ id: string; name: string; pin: string }>;
		onclose: () => void;
	}
	let { cards, onclose }: Props = $props();

	let panel = $state<HTMLElement | null>(null);

	// Панель стоїть угорі вкладки, а кнопка могла бути далеко внизу списку.
	$effect(() => panel?.scrollIntoView({ block: 'start' }));

	function csvCell(raw: string): string {
		const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
		return `"${neutralized.replace(/"/g, '""')}"`;
	}

	function downloadCsv() {
		const rows = ['id,name,pin', ...cards.map((p) => `${csvCell(p.id)},${csvCell(p.name)},${csvCell(p.pin)}`)];
		const blob = new Blob([`\uFEFF${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'ratings-pins.csv';
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 5000);
	}
</script>

<div class="rt-card rt-banner--warn rt-stack" style="scroll-margin-top:var(--rt-bar-h, 9rem);" bind:this={panel} data-testid="ratings-admin-pin-reveal-panel">
	<div class="rt-between">
		<strong>Картки з PIN ({cards.length}). PIN також видні в таблиці нижче.</strong>
		<div class="rt-row rt-no-print">
			<button type="button" class="rt-btn" data-testid="ratings-admin-pins-csv-btn" onclick={downloadCsv}>CSV</button>
			<button type="button" class="rt-btn" data-testid="ratings-admin-pins-print-btn" onclick={() => window.print()}>Друк карток</button>
			<button type="button" class="rt-btn rt-btn--primary" data-testid="ratings-admin-pins-dismiss-btn" onclick={onclose}>Закрити</button>
		</div>
	</div>
	<div class="rt-pin-grid">
		{#each cards as p (p.id)}
			<div class="rt-pin-card">
				<div class="rt-muted">ОТШ · Рейтинги</div>
				<div style="font-weight:700;margin:0.25rem 0;">{p.name}</div>
				<div style="font-family:monospace;font-size:1.6rem;letter-spacing:0.2em;" data-testid="ratings-admin-pin-value-{p.id}">{p.pin}</div>
			</div>
		{/each}
	</div>
</div>
