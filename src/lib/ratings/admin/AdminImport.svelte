<script lang="ts">
	import { ratingsApi } from '../firebase/api.ts';
	import type { ImportReport } from '../import/plan.ts';
	import { agentInstructions, exportFile, templateFile, type CurrentData } from '../import/template.ts';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';

	interface Props {
		admin: AdminRatingsStore;
	}
	let { admin }: Props = $props();

	let busy = $state(false);
	let file = $state<unknown>(null);
	let fileName = $state('');
	let report = $state<ImportReport | null>(null);
	let notice = $state<string | null>(null);
	let errorMsg = $state<string | null>(null);

	const current = (): CurrentData => ({
		subjects: admin.subjects,
		teachers: admin.teachers,
		groups: admin.groups,
		enrollments: admin.enrollments,
		assignments: admin.assignments
	});

	function download(name: string, text: string, type: string) {
		const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
		const a = document.createElement('a');
		a.href = url;
		a.download = name;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 5000);
	}

	async function preview(data: unknown) {
		busy = true;
		notice = null;
		errorMsg = null;
		report = null;
		try {
			report = await ratingsApi.adminImport({ file: data });
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося перевірити файл.';
		} finally {
			busy = false;
		}
	}

	async function pick(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const chosen = input.files?.[0];
		// Щоб повторний вибір того самого (виправленого) файлу знову викликав подію.
		input.value = '';
		if (!chosen) return;
		fileName = chosen.name;
		report = null;
		file = null;
		try {
			file = JSON.parse((await chosen.text()).replace(/^\uFEFF/, ''));
		} catch {
			errorMsg = `${chosen.name}: це не JSON.`;
			return;
		}
		await preview(file);
	}

	async function apply() {
		if (!report) return;
		busy = true;
		errorMsg = null;
		try {
			await ratingsApi.adminImport({ file, apply: true, planHash: report.hash });
			await admin.loadAll({ silent: true });
			notice = `Записано: ${fileName}`;
			report = null;
			file = null;
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося записати.';
		} finally {
			busy = false;
		}
	}

	const rows = $derived(
		report?.summary
			? ([
					['Предмети', report.summary.subjects],
					['Викладачі', report.summary.teachers],
					['Групи', report.summary.groups],
					['Учні', report.summary.students],
					['Призначення', report.summary.assignments]
				] as const)
			: []
	);
	const hasChanges = $derived(rows.some(([, c]) => c.create + c.update > 0) || (report?.summary?.cells ?? 0) > 0);
</script>

<section class="rt-stack" data-testid="ratings-admin-import-section">
	<h2 class="rt-title">Імпорт із файлу</h2>
	<p class="rt-muted" style="margin:0;">
		Один JSON-файл: викладачі, групи, учні й хто що веде. Спершу перегляд, запис — окремою кнопкою. Імпорт нічого не видаляє й
		не чіпає оцінки. Файли з іменами дітей не зберігайте в репозиторії.
	</p>

	<div class="rt-row">
		<button
			type="button"
			class="rt-btn"
			data-testid="ratings-admin-import-instructions-btn"
			onclick={() => download('ratings-import-instruction.md', agentInstructions(admin.yearId, current()), 'text/markdown')}
		>
			Інструкція для AI-агента
		</button>
		<button
			type="button"
			class="rt-btn"
			data-testid="ratings-admin-import-template-btn"
			onclick={() => download('ratings-import-template.json', JSON.stringify(templateFile(admin.yearId), null, 2), 'application/json')}
		>
			Шаблон JSON
		</button>
		<button
			type="button"
			class="rt-btn"
			data-testid="ratings-admin-import-export-btn"
			onclick={() => download(`ratings-${admin.yearId}.json`, JSON.stringify(exportFile(admin.yearId, current()), null, 2), 'application/json')}
		>
			Вивантажити поточні дані
		</button>
	</div>

	<label class="rt-card rt-row">
		<strong>Файл для імпорту</strong>
		<input type="file" accept=".json,application/json" disabled={busy} onchange={pick} data-testid="ratings-admin-import-file-input" />
	</label>

	{#if busy}<p class="rt-muted" data-testid="ratings-admin-import-status">Зачекайте…</p>{/if}
	{#if notice}<p class="rt-banner" data-testid="ratings-admin-import-message">{notice}</p>{/if}
	{#if errorMsg}<p class="rt-banner rt-banner--err" role="alert" data-testid="ratings-admin-import-error">{errorMsg}</p>{/if}

	{#if report}
		<div class="rt-card rt-stack" data-testid="ratings-admin-import-report-card">
			<strong>{fileName}</strong>

			{#if report.errors.length > 0}
				<div class="rt-banner rt-banner--err" role="alert" data-testid="ratings-admin-import-errors-banner">
					<strong>Помилки ({report.errors.length}) — нічого не записано:</strong>
					<ul>
						{#each report.errors as line, i (i)}<li>{line}</li>{/each}
					</ul>
				</div>
			{/if}

			{#if report.summary}
				<div class="rt-table-wrap">
					<table class="rt-table">
						<thead><tr><th>Що</th><th>Додасться</th><th>Зміниться</th><th>Без змін</th></tr></thead>
						<tbody>
							{#each rows as [label, c] (label)}
								<tr><td>{label}</td><td>{c.create}</td><td>{c.update}</td><td>{c.same}</td></tr>
							{/each}
							<tr><td>Клітинки оцінок</td><td>{report.summary.cells}</td><td>—</td><td>—</td></tr>
						</tbody>
					</table>
				</div>
			{/if}

			{#if report.warnings.length > 0}
				<div class="rt-banner rt-banner--warn" data-testid="ratings-admin-import-warnings-banner">
					<strong>Зверніть увагу ({report.warnings.length}):</strong>
					<ul>
						{#each report.warnings as line, i (i)}<li>{line}</li>{/each}
					</ul>
				</div>
			{/if}

			{#if report.lines.length > 0}
				<details>
					<summary data-testid="ratings-admin-import-details-toggle">Повний перелік ({report.lines.length})</summary>
					<ul style="max-height:320px;overflow:auto;">
						{#each report.lines as line, i (i)}<li>{line}</li>{/each}
					</ul>
				</details>
			{/if}

			{#if report.errors.length === 0}
				<div class="rt-row">
					<button type="button" class="rt-btn rt-btn--primary" disabled={busy || !hasChanges} data-testid="ratings-admin-import-apply-btn" onclick={apply}>
						Записати в базу
					</button>
					{#if !hasChanges}<span class="rt-muted">У базі вже все це є.</span>{/if}
				</div>
			{/if}
		</div>
	{/if}
</section>
