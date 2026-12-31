<script lang="ts">
	import type { Semester, SlotType } from '../core/index.ts';
	import { ratingsApi } from '../firebase/api.ts';
	import type { GroupRecord, TeacherDataStore } from '../state/data.svelte.ts';
	import type { SyncController } from '../state/sync.svelte.ts';
	import SubjectSection from './SubjectSection.svelte';

	interface Props {
		group: GroupRecord;
		studentId: string;
		tid: string;
		semester: Semester;
		store: TeacherDataStore;
		sync: SyncController;
		serverClock: () => number;
		onBack: () => void;
		onSelectStudent: (studentId: string) => void;
		onSemester: (s: Semester) => void;
	}
	let { group, studentId, tid, semester, store, sync, serverClock, onBack, onSelectStudent, onSemester }: Props = $props();

	let expandedId = $state<string>('');
	let lastStudentId = $state<string>('');
	let slotBusy = $state(false);
	let noSlotsBusy = $state(false);
	let actionError = $state<string | null>(null);
	let electiveTitle = $state('');

	const activeStudents = $derived(
		store.enrollments.filter((e) => e.groupId === group.id && e.status === 'active')
	);
	const currentIdx = $derived(activeStudents.findIndex((e) => e.studentId === studentId));
	const enrollment = $derived(activeStudents[currentIdx]);
	const prevStudent = $derived(currentIdx > 0 ? activeStudents[currentIdx - 1] : null);
	const nextStudent = $derived(currentIdx >= 0 && currentIdx < activeStudents.length - 1 ? activeStudents[currentIdx + 1] : null);

	const cells = $derived(
		store.cells
			.filter((c) => c.studentId === studentId && c.groupId === group.id)
			.sort((a, b) => a.subjectKey.localeCompare(b.subjectKey, 'uk'))
	);
	const readiness = $derived(store.studentReadiness(studentId, group, semester, tid, sync));
	const isMaster = $derived(store.isMasterOf(group, tid));

	$effect(() => {
		if (studentId !== lastStudentId) {
			lastStudentId = studentId;
			expandedId = cells[0]?.id ?? '';
			actionError = null;
			electiveTitle = '';
			return;
		}
		if (!expandedId && cells.length > 0) {
			expandedId = cells[0].id;
		}
	});

	function statusFor(slot: SlotType) {
		return store.slotStatuses.find((s) => s.studentId === studentId && s.slot === slot);
	}

	async function claim(slot: SlotType) {
		slotBusy = true;
		actionError = null;
		try {
			await ratingsApi.claimSlot({
				studentId,
				slot,
				yearId: group.yearId,
				...(slot === 'elective' && electiveTitle.trim() ? { title: electiveTitle.trim() } : {})
			});
			electiveTitle = '';
		} catch (e) {
			actionError = e instanceof Error ? e.message : 'Не вдалося зайняти слот. Спробуйте ще раз.';
		} finally {
			slotBusy = false;
		}
	}

	async function toggleNoSlots() {
		if (!enrollment || noSlotsBusy) return;
		noSlotsBusy = true;
		actionError = null;
		try {
			await ratingsApi.confirmNoSlots({
				studentId,
				yearId: group.yearId,
				value: !enrollment.slotsConfirmedNone
			});
		} catch (e) {
			actionError = e instanceof Error ? e.message : 'Не вдалося оновити статус слотів.';
		} finally {
			noSlotsBusy = false;
		}
	}
</script>

<section class="rt-stack" data-testid="ratings-student-card-section">
	<div class="rt-between">
		<div class="rt-row">
			<button type="button" class="rt-btn rt-btn--ghost" data-testid="ratings-back-students-btn" onclick={onBack}>
				← {group.code}
			</button>
			<strong data-testid="ratings-student-name-value">
				{#if enrollment}№{enrollment.no} {enrollment.displayName}{/if}
			</strong>
			{#if readiness.ready}
				<span class="rt-badge rt-badge--ok" data-testid="ratings-student-ready-badge">✓ Готово</span>
			{/if}
		</div>
		<div class="rt-row">
			<button type="button" class="rt-btn" disabled={!prevStudent} aria-label="Попередній учень" data-testid="ratings-prev-student-btn" onclick={() => prevStudent && onSelectStudent(prevStudent.studentId)}>‹</button>
			<button type="button" class="rt-btn" disabled={!nextStudent} aria-label="Наступний учень" data-testid="ratings-next-student-btn" onclick={() => nextStudent && onSelectStudent(nextStudent.studentId)}>›</button>
		</div>
	</div>

	<div class="rt-row">
		<button type="button" class="rt-btn" class:rt-btn--active={semester === 1} data-testid="ratings-card-sem-1-btn" onclick={() => onSemester(1)}>I семестр</button>
		<button type="button" class="rt-btn" class:rt-btn--active={semester === 2} data-testid="ratings-card-sem-2-btn" onclick={() => onSemester(2)}>II семестр</button>
	</div>

	{#each cells as cell (cell.id)}
		<SubjectSection
			{cell}
			{group}
			{semester}
			{store}
			{sync}
			canEdit={cell.writers.includes(tid)}
			expanded={expandedId === cell.id}
			{serverClock}
			onToggle={() => (expandedId = expandedId === cell.id ? '' : cell.id)}
		/>
	{/each}

	<div class="rt-card rt-stack" data-testid="ratings-slots-section">
		<strong>Індивідуальні предмети (слоти)</strong>
		{#if actionError}
			<p class="rt-banner rt-banner--err" role="alert" style="margin:0;">{actionError}</p>
		{/if}
		{#each ['indSpeech', 'elective'] as slotKey (slotKey)}
			{@const st = statusFor(slotKey as SlotType)}
			{@const mine = cells.some((c) => c.kind === 'slot' && c.slot === slotKey && c.teacherId === tid && c.slotState !== 'rejected')}
			<div class="rt-between" style="padding:0.4rem 0;border-top:1px solid rgba(128,128,128,0.2);">
				<div>
					<strong>{slotKey === 'indSpeech' ? 'Сценічне мовлення (індивідуальне)' : 'Предмет за вибором'}</strong>
					{#if mine}
						<span class="rt-badge rt-badge--ok">ваш</span>
					{:else if st?.filled}
						<p class="rt-muted" style="margin:0.15rem 0 0;font-size:0.85rem;">
							Уже внесено: {st.activeTeacherName ?? 'інший викладач'}
						</p>
					{:else}
						<p class="rt-muted" style="margin:0.15rem 0 0;font-size:0.85rem;">Вільний слот</p>
					{/if}
				</div>
				{#if !mine}
					<div class="rt-row">
						{#if slotKey === 'elective'}
							<input
								type="text"
								class="rt-input"
								style="width:140px;"
								placeholder="Назва (опц.)"
								bind:value={electiveTitle}
								data-testid="ratings-elective-title-input"
							/>
						{/if}
						<button
							type="button"
							class="rt-btn"
							disabled={slotBusy}
							data-testid="ratings-claim-slot-{slotKey}-btn"
							onclick={() => claim(slotKey as SlotType)}
						>
							{st?.filled ? 'Внести своє / запит' : 'Зайняти'}
						</button>
					</div>
				{/if}
			</div>
		{/each}

		{#if isMaster && enrollment}
			<button
				type="button"
				class="rt-btn"
				class:rt-btn--active={enrollment.slotsConfirmedNone}
				disabled={noSlotsBusy}
				aria-pressed={enrollment.slotsConfirmedNone}
				data-testid="ratings-confirm-no-slots-btn"
				onclick={toggleNoSlots}
			>
				{enrollment.slotsConfirmedNone ? '✓ Інших предметів немає' : 'Позначити: інших предметів немає'}
			</button>
		{/if}
	</div>
</section>
