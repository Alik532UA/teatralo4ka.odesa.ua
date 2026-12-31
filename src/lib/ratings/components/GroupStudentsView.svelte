<script lang="ts">
	import type { Semester } from '../core/index.ts';
	import type { GroupRecord, TeacherDataStore } from '../state/data.svelte.ts';
	import type { SyncController } from '../state/sync.svelte.ts';
	import GroupTableMode from './GroupTableMode.svelte';

	interface Props {
		group: GroupRecord;
		tid: string;
		semester: Semester;
		viewMode: 'student' | 'table';
		store: TeacherDataStore;
		sync: SyncController;
		serverClock: () => number;
		onBack: () => void;
		onSemester: (s: Semester) => void;
		onViewMode: (m: 'student' | 'table') => void;
		onOpenStudent: (studentId: string) => void;
		onOpenCards: () => void;
	}
	let {
		group,
		tid,
		semester,
		viewMode,
		store,
		sync,
		serverClock,
		onBack,
		onSemester,
		onViewMode,
		onOpenStudent,
		onOpenCards
	}: Props = $props();

	let tab = $state<'all' | 'missing'>('all');
	const isMaster = $derived(store.isMasterOf(group, tid));

	const mySubjectKeys = $derived.by(() => {
		const keys = isMaster
			? group.subjects.map((s) => s.key)
			: store.assignments
					.filter((a) => a.groupId === group.id && a.status !== 'rejected')
					.map((a) => a.subjectKey.replace(/^slot:/, ''));
		return [...new Set(keys)];
	});
	let selectedSubject = $state('');
	const activeSubject = $derived(
		mySubjectKeys.includes(selectedSubject) ? selectedSubject : (mySubjectKeys[0] ?? '')
	);

	const rows = $derived(
		store.enrollments
			.filter((e) => e.groupId === group.id && e.status === 'active')
			.map((e) => ({
				enrollment: e,
				readiness: store.studentReadiness(e.studentId, group, semester, tid, sync)
			}))
	);
	const readyCount = $derived(rows.filter((r) => r.readiness.ready).length);
	const visibleRows = $derived(tab === 'missing' ? rows.filter((r) => !r.readiness.ready) : rows);
</script>

<section class="rt-stack" data-testid="ratings-group-students-section">
	<div class="rt-between">
		<div class="rt-row">
			<button type="button" class="rt-btn rt-btn--ghost" data-testid="ratings-back-groups-btn" onclick={onBack}>
				← Групи
			</button>
			<h2 class="rt-title" data-testid="ratings-group-title">{group.code}</h2>
			{#if isMaster}<span class="rt-badge rt-badge--ok">Готово {readyCount}/{rows.length}</span>{/if}
		</div>
		<div class="rt-row">
			<button type="button" class="rt-btn" class:rt-btn--active={semester === 1} data-testid="ratings-grp-sem-1-btn" onclick={() => onSemester(1)}>I</button>
			<button type="button" class="rt-btn" class:rt-btn--active={semester === 2} data-testid="ratings-grp-sem-2-btn" onclick={() => onSemester(2)}>II</button>
		</div>
	</div>

	<div class="rt-between">
		<div class="rt-row">
			<button type="button" class="rt-btn" class:rt-btn--active={viewMode === 'student'} data-testid="ratings-mode-student-btn" onclick={() => onViewMode('student')}>
				По учню
			</button>
			<button type="button" class="rt-btn" class:rt-btn--active={viewMode === 'table'} data-testid="ratings-mode-table-btn" onclick={() => onViewMode('table')}>
				Список групи
			</button>
		</div>
		{#if isMaster}
			<button type="button" class="rt-btn rt-btn--primary" data-testid="ratings-open-cards-btn" onclick={onOpenCards}>
				Табелі (PDF / ZIP)
			</button>
		{/if}
	</div>

	{#if isMaster}
		<div class="rt-row">
			<button type="button" class="rt-btn" class:rt-btn--active={tab === 'all'} data-testid="ratings-tab-all-btn" onclick={() => (tab = 'all')}>Усі учні</button>
			<button type="button" class="rt-btn" class:rt-btn--active={tab === 'missing'} data-testid="ratings-tab-missing-btn" onclick={() => (tab = 'missing')}>
				Хто не заповнив ({rows.length - readyCount})
			</button>
		</div>
	{/if}

	{#if viewMode === 'table'}
		{#if mySubjectKeys.length > 1}
			<select class="rt-select" bind:value={selectedSubject} aria-label="Предмет" data-testid="ratings-table-subject-select">
				{#each mySubjectKeys as k (k)}
					<option value={k}>{store.subjectTitle(k)}</option>
				{/each}
			</select>
		{/if}
		<GroupTableMode
			{group}
			{tid}
			subjectKey={activeSubject}
			{semester}
			{store}
			{sync}
			{serverClock}
			onOpenStudent={onOpenStudent}
		/>
	{:else}
		<div class="rt-stack" data-testid="ratings-students-list">
			{#each visibleRows as r (r.enrollment.studentId)}
				<button
					type="button"
					class="rt-card"
					style="width:100%;text-align:left;cursor:pointer;margin:0;"
					data-testid="ratings-student-row-{r.enrollment.studentId}"
					onclick={() => onOpenStudent(r.enrollment.studentId)}
				>
					<div class="rt-between">
						<span><strong>{r.enrollment.no}.</strong> {r.enrollment.displayName}</span>
						<span class="rt-row">
							<span class="rt-dots" aria-hidden="true">
								{#each Array.from({ length: r.readiness.totalRequired }, (_, i) => i) as idx (idx)}
									<span class="rt-dot" class:rt-dot--filled={idx < r.readiness.filledRequired}></span>
								{/each}
							</span>
							{#if r.readiness.ready}
								<span class="rt-badge rt-badge--ok">✓</span>
							{/if}
						</span>
					</div>
					{#if tab === 'missing' && r.readiness.missingSubjectKeys.length > 0}
						<p class="rt-muted" style="margin:0.25rem 0 0;font-size:0.82rem;">
							Бракує: {r.readiness.missingSubjectKeys.map((k) => store.subjectShort(k)).join(', ')}
						</p>
					{/if}
				</button>
			{/each}
		</div>
	{/if}
</section>
