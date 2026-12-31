<script lang="ts">
	import {
		CONVERSION_TABLES_V1,
		columnsFor,
		explainResult,
		type FieldKey,
		type LessonsPerWeek,
		type Semester,
		type SubjectKind
	} from '../core/index.ts';
	import { ratingsApi } from '../firebase/api.ts';
	import type { CellRecord, GroupRecord, TeacherDataStore } from '../state/data.svelte.ts';
	import type { SyncController } from '../state/sync.svelte.ts';
	import LinkedField from './LinkedField.svelte';

	interface Props {
		cell: CellRecord;
		group: GroupRecord;
		semester: Semester;
		store: TeacherDataStore;
		sync: SyncController;
		canEdit: boolean;
		expanded: boolean;
		serverClock: () => number;
		onToggle: () => void;
	}
	let { cell, group, semester, store, sync, canEdit, expanded, serverClock, onToggle }: Props = $props();

	let showExplain = $state(false);
	let lpwBusy = $state(false);
	let lpwError = $state<string | null>(null);

	const subjectKind: SubjectKind = $derived(
		cell.kind === 'slot' ? (cell.slot === 'indSpeech' ? 'slotIndSpeech' : 'slotElective') : 'group'
	);
	const allowedCols = $derived(
		columnsFor({ groupKind: group.kind, subjectKind, subjectKey: cell.subjectKey, semester })
	);
	const input = $derived(store.effectiveInput(cell, semester, sync));
	const result = $derived(store.effectiveResult(cell, group, semester, sync));
	const explainText = $derived(
		explainResult(
			input,
			{
				groupKind: group.kind,
				subjectKind,
				subjectKey: cell.subjectKey,
				semester,
				lessonsPerWeek: cell.lessonsPerWeek,
				naThreshold: store.naThreshold,
				tables: CONVERSION_TABLES_V1
			},
			result
		)
	);
	const frozen = $derived(store.semFrozen[semester]);
	const disabled = $derived(!canEdit || frozen || cell.slotState === 'rejected');

	const LABELS: Record<FieldKey, string> = {
		att: 'Відвідування',
		beh: 'Поведінка',
		ctl: 'Контрольний захід',
		work: 'Робота на уроці'
	};

	const badgeText = $derived(
		result.state === 'num' ? `${result.value}` : result.state === 'NA' ? 'NA' : '—'
	);

	async function changeLpw(next: LessonsPerWeek) {
		lpwBusy = true;
		lpwError = null;
		try {
			await ratingsApi.setLessonsPerWeek({
				groupId: group.id,
				subjectKey: cell.subjectKey,
				value: next
			});
		} catch (e) {
			lpwError = e instanceof Error ? e.message : 'Не вдалося змінити кількість уроків на тиждень.';
		} finally {
			lpwBusy = false;
		}
	}
</script>

<section class="rt-card" style="padding:0;" data-testid="ratings-subject-{cell.subjectKey}-section">
	<button
		type="button"
		class="rt-btn rt-btn--ghost"
		style="width:100%;justify-content:space-between;padding:0.85rem 1rem;"
		aria-expanded={expanded}
		data-testid="ratings-subject-{cell.subjectKey}-toggle"
		onclick={onToggle}
	>
		<span>
			<strong>{cell.title ? `${store.subjectTitle(cell.subjectKey)}: ${cell.title}` : store.subjectTitle(cell.subjectKey)}</strong>
			{#if cell.slotState === 'pending'}
				<span class="rt-badge rt-badge--warn" style="margin-left:0.4rem;">Очікує рішення</span>
			{:else if cell.slotState === 'rejected'}
				<span class="rt-badge rt-badge--err" style="margin-left:0.4rem;">Відхилено</span>
			{/if}
			{#if !canEdit}
				<span class="rt-muted" style="margin-left:0.4rem;">(лише читання)</span>
			{/if}
		</span>
		<span class="rt-row">
			<span class="rt-muted">{result.inputsCount} полів</span>
			<span
				class="rt-badge"
				class:rt-badge--ok={result.state === 'num'}
				class:rt-badge--na={result.state === 'NA'}
				data-testid="ratings-subject-{cell.subjectKey}-value"
			>
				{badgeText}
			</span>
		</span>
	</button>

	{#if expanded}
		<div style="padding:0 1rem 1rem;">
			{#if frozen}
				<p class="rt-banner rt-banner--warn" data-testid="ratings-frozen-banner">Семестр закрито для змін.</p>
			{/if}

			{#if lpwError}
				<p class="rt-banner rt-banner--err" role="alert" style="margin:0 0 0.35rem;">{lpwError}</p>
			{/if}

			{#if canEdit && cell.kind === 'subject'}
				<div class="rt-row rt-muted" style="font-size:0.85rem;margin-bottom:0.35rem;">
					<span>Уроків на тиждень:</span>
					{#each [1, 2, 3] as n (n)}
						<button
							type="button"
							class="rt-btn"
							class:rt-btn--active={cell.lessonsPerWeek === n}
							style="min-height:44px;padding:0.25rem 0.65rem;"
							disabled={lpwBusy || frozen}
							data-testid="ratings-lpw-{cell.subjectKey}-{n}-btn"
							onclick={() => changeLpw(n as LessonsPerWeek)}
						>{n}</button>
					{/each}
				</div>
			{/if}

			{#each allowedCols as field (field)}
				<LinkedField
					{field}
					label={LABELS[field]}
					value={input[field]}
					lessonsPerWeek={cell.lessonsPerWeek}
					disabled={disabled || input.na}
					syncState={sync.fieldState(cell.id, semester, field)}
					onchange={(val) => {
						void sync.enqueue({ cellId: cell.id, sem: semester, field, value: val, t: serverClock() });
					}}
					onblur={() => {
						void sync.onBlur(cell.id, semester, field);
					}}
				/>
			{/each}

			<div class="rt-between" style="margin-top:0.75rem;">
				<button
					type="button"
					class="rt-btn"
					class:rt-btn--active={input.na}
					{disabled}
					aria-pressed={input.na}
					data-testid="ratings-na-{cell.subjectKey}-toggle"
					onclick={() => {
						void sync.enqueue({
							cellId: cell.id,
							sem: semester,
							field: 'na',
							value: { na: !input.na },
							t: serverClock()
						});
					}}
				>
					{input.na ? 'Скасувати «Не атестовано»' : 'Не атестовано'}
				</button>

				<button
					type="button"
					class="rt-btn rt-btn--ghost"
					data-testid="ratings-explain-{cell.subjectKey}-btn"
					onclick={() => (showExplain = !showExplain)}
				>
					Як рахується?
				</button>
			</div>

			{#if result.state === 'NA' && result.reason === 'below'}
				<p class="rt-muted" style="margin:0.4rem 0 0;" data-testid="ratings-na-auto-text">
					Автоматичне NA: рахунок {result.rawGrade} &lt; порогу {store.naThreshold}.
				</p>
			{/if}

			{#if showExplain}
				<p class="rt-muted" style="margin:0.45rem 0 0;font-size:0.88rem;" data-testid="ratings-explain-{cell.subjectKey}-text">
					{explainText}
				</p>
			{/if}
		</div>
	{/if}
</section>
