<script lang="ts">
	import {
		LESSONS_PER_WEEK,
		PERCENT_GRADE_ROWS,
		missedRows,
		type LessonsPerWeek
	} from '#lib/data/teacherGuidePercent';

	let lessons = $state<LessonsPerWeek>(1);
	const rows = $derived(missedRows(lessons));

	const LABEL: Record<LessonsPerWeek, string> = { 1: '1 урок', 2: '2 уроки', 3: '3 уроки' };
</script>

<div class="percent" data-testid="teacher-guide-percent-section">
	<p class="tg-lead">
		<strong>Відвідування.</strong> Оберіть, скільки уроків на тиждень у предмета, знайдіть кількість
		пропущених уроків і впишіть відсоток.
	</p>

	<div class="choices" role="group" aria-label="Скільки уроків на тиждень">
		{#each LESSONS_PER_WEEK as n (n)}
			<button
				type="button"
				class="tg-btn"
				aria-pressed={lessons === n}
				data-testid="teacher-guide-percent-{n}-btn"
				onclick={() => (lessons = n)}
			>
				{LABEL[n]}
			</button>
		{/each}
	</div>

	<table data-testid="teacher-guide-percent-missed-list">
		<caption>{LABEL[lessons]} на тиждень</caption>
		<thead>
			<tr><th scope="col">Пропущено уроків</th><th scope="col">Відсоток</th><th scope="col">Оцінка</th></tr>
		</thead>
		<tbody>
			{#each rows as row (row.missed)}
				<tr><th scope="row">{row.missed}</th><td>{row.percent}%</td><td>{row.grade}</td></tr>
			{/each}
		</tbody>
	</table>

	<p class="tg-lead">
		<strong>Контрольний захід і робота на уроці.</strong> Відсоток і відповідна оцінка:
	</p>
	<table data-testid="teacher-guide-percent-grade-list">
		<caption>Відсоток — оцінка</caption>
		<thead>
			<tr><th scope="col">Відсоток</th><th scope="col">Оцінка</th></tr>
		</thead>
		<tbody>
			{#each PERCENT_GRADE_ROWS as row (row.grade)}
				<tr><th scope="row">{row.from}–{row.to}%</th><td>{row.grade}</td></tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.percent {
		display: grid;
		gap: 0.75rem;
		margin-top: 0.5rem;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	table {
		width: 100%;
		max-width: 22rem;
		border-collapse: collapse;
		font-size: 0.95rem;
	}
	caption {
		padding-bottom: 0.4rem;
		color: var(--text-title);
		font-weight: 700;
		text-align: left;
	}
	th,
	td {
		padding: 0.4rem 0.6rem;
		border: var(--hairline-width) solid var(--border-main);
		text-align: center;
	}
	thead th {
		background: var(--bg-surface);
		color: var(--text-title);
		font-weight: 600;
	}
	tbody th {
		color: var(--text-main);
		font-weight: 400;
	}
</style>
