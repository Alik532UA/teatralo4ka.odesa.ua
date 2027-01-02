<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { ratingsApi } from '../firebase/api.ts';
	import type { ImportReport } from '../import/plan.ts';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';
	import { nextYearId, rolloverFile, rolloverRows, shiftDate, type YearSemesters } from './years.ts';

	interface Props {
		admin: AdminRatingsStore;
		oncreated: (yearId: string) => void;
	}
	let { admin, oncreated }: Props = $props();

	const source = () => ({
		subjects: admin.subjects,
		teachers: admin.teachers,
		groups: admin.groups,
		enrollments: admin.enrollments,
		assignments: admin.assignments
	});

	// Чернетка знімається з року, відкритого в шапці, один раз: далі її править людина.
	const initial = untrack(() => {
		const semesters = admin.yearDoc?.semesters as YearSemesters | undefined;
		const shifted = (n: '1' | '2') => ({ start: shiftDate(semesters?.[n]?.start ?? ''), end: shiftDate(semesters?.[n]?.end ?? '') });
		return {
			// Дати зсуваються від відкритого року, тож і назва — наступна саме за ним.
			yearId: nextYearId(admin.yearId),
			semesters: { '1': shifted('1'), '2': shifted('2') },
			rows: rolloverRows(source())
		};
	});

	let yearId = $state(initial.yearId);
	let semesters = $state(initial.semesters);
	let rows = $state(initial.rows);
	let report = $state<ImportReport | null>(null);
	let file = $state<unknown>(null);
	let busy = $state(false);

	async function check() {
		if (!/^\d{4}-\d{4}$/.test(yearId)) return toast.error('Навчальний рік пишеться як 2027-2028.');
		if (admin.years.includes(yearId)) return toast.error(`Рік ${yearId} уже є.`);
		if (Object.values(semesters).some((s) => !s.start || !s.end || s.start >= s.end)) {
			return toast.error('Перевірте дати семестрів: початок має бути раніше за кінець.');
		}
		busy = true;
		try {
			file = rolloverFile(source(), {
				yearId,
				semesters: $state.snapshot(semesters),
				naThreshold: Number(admin.yearDoc?.naThreshold ?? 4),
				rows: $state.snapshot(rows)
			});
			report = await ratingsApi.adminImport({ file });
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Не вдалося перевірити.');
		} finally {
			busy = false;
		}
	}

	async function create() {
		if (!report) return;
		busy = true;
		try {
			await ratingsApi.adminImport({ file, apply: true, planHash: report.hash });
			toast.success(`Створено ${yearId}. Викладачі побачать його, коли зробите поточним.`);
			await admin.loadAll({ silent: true });
			oncreated(yearId);
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Не вдалося створити рік.');
		} finally {
			busy = false;
		}
	}
</script>

<div class="rt-card rt-stack" data-testid="ratings-admin-new-year-panel" oninput={() => (report = null)}>
	<strong>Новий навчальний рік на основі {admin.yearId}</strong>
	<div class="rt-row">
		<label>Рік <input class="rt-input" style="max-width:150px;" bind:value={yearId} data-testid="ratings-admin-new-year-input" /></label>
		{#each ['1', '2'] as const as n (n)}
			<label>{n === '1' ? 'I' : 'II'} семестр з <input type="date" class="rt-input" bind:value={semesters[n].start} data-testid="ratings-admin-new-s{n}-start-input" /></label>
			<label>по <input type="date" class="rt-input" bind:value={semesters[n].end} data-testid="ratings-admin-new-s{n}-end-input" /></label>
		{/each}
	</div>

	{#if rows.length > 0}
		<p class="rt-muted" style="margin:0;">Позначені групи переходять у новий рік з учнями, предметами й викладачами. Зніміть позначку з випускних. Оцінки {admin.yearId} лишаються на місці.</p>
		<div class="rt-table-wrap">
			<table class="rt-table rt-table--compact">
				<thead><tr><th>Перенести</th><th>Було</th><th>Стане</th><th>Тип</th><th>Учнів</th></tr></thead>
				<tbody>
					{#each rows as row (row.from)}
						<tr>
							<td><input type="checkbox" aria-label="Перенести {row.from}" bind:checked={row.include} data-testid="ratings-admin-roll-{row.from}-checkbox" /></td>
							<td>{row.from}</td>
							<td><input class="rt-input" style="max-width:130px;" aria-label="Нова назва {row.from}" disabled={!row.include} bind:value={row.code} data-testid="ratings-admin-roll-{row.from}-input" /></td>
							<td>
								<select class="rt-select" style="max-width:90px;" aria-label="Тип {row.from}" disabled={!row.include} bind:value={row.kind} data-testid="ratings-admin-roll-{row.from}-select">
									<option value="E">E</option>
									<option value="T">T</option>
								</select>
							</td>
							<td>{row.students}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}

	{#if report}
		{#if report.errors.length > 0}
			<div class="rt-banner rt-banner--err" role="alert">
				<strong>Помилки — нічого не записано:</strong>
				<ul>{#each report.errors as line, i (i)}<li>{line}</li>{/each}</ul>
			</div>
		{:else if report.summary}
			<p class="rt-banner" data-testid="ratings-admin-new-year-message">
				Буде створено: рік {yearId}, груп {report.summary.groups.create}, учнів {report.summary.students.create}, призначень {report.summary.assignments.create}.
			</p>
		{/if}
	{/if}

	<div class="rt-row">
		<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-admin-new-year-check-btn" onclick={check}>Перевірити</button>
		<button type="button" class="rt-btn rt-btn--primary" disabled={busy || !report || report.errors.length > 0} data-testid="ratings-admin-new-year-create-btn" onclick={create}>
			Створити рік
		</button>
	</div>
</div>
