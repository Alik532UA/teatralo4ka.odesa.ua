<script lang="ts">
	import {
		CONVERSION_TABLES_V1,
		columnsFor,
		computeFieldView,
		fieldFromMissed,
		fieldFromPercent,
		type Semester,
		type SubjectKind
	} from '../core/index.ts';
	import type { GroupRecord, TeacherDataStore } from '../state/data.svelte.ts';
	import type { SyncController } from '../state/sync.svelte.ts';

	interface Props {
		group: GroupRecord;
		subjectKey: string;
		semester: Semester;
		store: TeacherDataStore;
		sync: SyncController;
		serverClock: () => number;
		onOpenStudent: (studentId: string) => void;
	}
	let { group, subjectKey, semester, store, sync, serverClock, onOpenStudent }: Props = $props();

	const subjectKind: SubjectKind = $derived(
		subjectKey === 'indSpeech' ? 'slotIndSpeech' : subjectKey === 'elective' ? 'slotElective' : 'group'
	);
	const cols = $derived(columnsFor({ groupKind: group.kind, subjectKind, subjectKey, semester }));
	const frozen = $derived(store.semFrozen[semester]);

	function cellFor(studentId: string) {
		return store.cells.find((c) => c.studentId === studentId && c.subjectKey === subjectKey);
	}
</script>

<div class="rt-table-wrap" data-testid="ratings-group-table-section">
	<table class="rt-table">
		<thead>
			<tr>
				<th>№</th>
				<th>Учень</th>
				{#if cols.includes('att')}<th>Відв. %</th><th>Проп.</th>{/if}
				{#if cols.includes('beh')}<th>Повед.</th>{/if}
				{#if cols.includes('ctl')}<th>Контр. %</th>{/if}
				{#if cols.includes('work')}<th>Робота %</th>{/if}
				<th>Підсумок</th>
				<th>NA</th>
			</tr>
		</thead>
		<tbody>
			{#each store.enrollments.filter((e) => e.groupId === group.id && e.status === 'active') as e (e.studentId)}
				{@const cell = cellFor(e.studentId)}
				{#if cell}
					{@const inp = store.effectiveInput(cell, semester, sync)}
					{@const res = store.effectiveResult(cell, group, semester, sync)}
					{@const attV = computeFieldView('att', inp.att, cell.lessonsPerWeek, CONVERSION_TABLES_V1)}
					{@const ctlV = computeFieldView('ctl', inp.ctl, cell.lessonsPerWeek, CONVERSION_TABLES_V1)}
					{@const workV = computeFieldView('work', inp.work, cell.lessonsPerWeek, CONVERSION_TABLES_V1)}
					<tr>
						<td>{e.no}</td>
						<td>
							<button type="button" class="rt-btn rt-btn--ghost" style="padding:0.2rem 0.35rem;justify-content:flex-start;" data-testid="ratings-table-student-{e.studentId}-btn" onclick={() => onOpenStudent(e.studentId)}>
								{e.displayName}
							</button>
						</td>
						{#if cols.includes('att')}
							<td>
								<input type="number" class="rt-input" style="width:70px;" min="0" max="100" disabled={frozen || inp.na} value={attV.percent ?? ''} data-testid="ratings-tbl-att-{e.studentId}-input" oninput={(ev) => { const v = (ev.currentTarget as HTMLInputElement).value; if (v !== '') void sync.enqueue({ cellId: cell.id, sem: semester, field: 'att', value: fieldFromPercent(Number(v)), t: serverClock() }); }} />
							</td>
							<td>
								<input type="number" class="rt-input" style="width:62px;" min="0" max="50" disabled={frozen || inp.na} value={attV.missed ?? ''} data-testid="ratings-tbl-missed-{e.studentId}-input" oninput={(ev) => { const v = (ev.currentTarget as HTMLInputElement).value; if (v !== '') void sync.enqueue({ cellId: cell.id, sem: semester, field: 'att', value: fieldFromMissed(Number(v)), t: serverClock() }); }} />
							</td>
						{/if}
						{#if cols.includes('beh')}
							<td>
								<input type="number" class="rt-input" style="width:62px;" min="0" max="12" disabled={frozen || inp.na} value={inp.beh?.kind === 'num' ? inp.beh.grade ?? '' : ''} data-testid="ratings-tbl-beh-{e.studentId}-input" oninput={(ev) => { const v = (ev.currentTarget as HTMLInputElement).value; if (v !== '') void sync.enqueue({ cellId: cell.id, sem: semester, field: 'beh', value: { kind: 'num', src: 'grade', grade: Math.min(12, Math.max(0, Math.trunc(Number(v)))) }, t: serverClock() }); }} />
							</td>
						{/if}
						{#if cols.includes('ctl')}
							<td>
								<input type="number" class="rt-input" style="width:70px;" min="0" max="100" disabled={frozen || inp.na} value={ctlV.percent ?? ''} data-testid="ratings-tbl-ctl-{e.studentId}-input" oninput={(ev) => { const v = (ev.currentTarget as HTMLInputElement).value; if (v !== '') void sync.enqueue({ cellId: cell.id, sem: semester, field: 'ctl', value: fieldFromPercent(Number(v)), t: serverClock() }); }} />
							</td>
						{/if}
						{#if cols.includes('work')}
							<td>
								<input type="number" class="rt-input" style="width:70px;" min="0" max="100" disabled={frozen || inp.na} value={workV.percent ?? ''} data-testid="ratings-tbl-work-{e.studentId}-input" oninput={(ev) => { const v = (ev.currentTarget as HTMLInputElement).value; if (v !== '') void sync.enqueue({ cellId: cell.id, sem: semester, field: 'work', value: fieldFromPercent(Number(v)), t: serverClock() }); }} />
							</td>
						{/if}
						<td>
							<span class="rt-badge" class:rt-badge--ok={res.state === 'num'} class:rt-badge--na={res.state === 'NA'}>
								{res.state === 'num' ? res.value : res.state === 'NA' ? 'NA' : '—'}
							</span>
						</td>
						<td>
							<button type="button" class="rt-btn" class:rt-btn--active={inp.na} disabled={frozen} aria-pressed={inp.na} data-testid="ratings-tbl-na-{e.studentId}-toggle" onclick={() => void sync.enqueue({ cellId: cell.id, sem: semester, field: 'na', value: { na: !inp.na }, t: serverClock() })}>NA</button>
						</td>
					</tr>
				{/if}
			{/each}
		</tbody>
	</table>
</div>
