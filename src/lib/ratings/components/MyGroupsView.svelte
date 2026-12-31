<script lang="ts">
	import type { Semester } from '../core/index.ts';
	import type { GroupRecord, TeacherDataStore } from '../state/data.svelte.ts';

	interface Props {
		store: TeacherDataStore;
		tid: string;
		semester: Semester | 'year';
		onSemester: (s: Semester | 'year') => void;
		onOpenGroup: (group: GroupRecord) => void;
		onEditGroups: () => void;
	}
	let { store, tid, semester, onSemester, onOpenGroup, onEditGroups }: Props = $props();

	function mySubjectsIn(g: GroupRecord): string {
		const keys = store.assignments
			.filter((a) => a.groupId === g.id && a.status !== 'rejected')
			.map((a) => a.subjectKey.replace(/^slot:/, ''));
		return [...new Set(keys)].map((k) => store.subjectTitle(k)).join(', ');
	}
</script>

<section class="rt-stack" data-testid="ratings-my-groups-section">
	<div class="rt-between">
		<h2 class="rt-title" data-testid="ratings-my-groups-title">Мої групи</h2>
		<button type="button" class="rt-btn" data-testid="ratings-edit-groups-btn" onclick={onEditGroups}>
			Змінити групи
		</button>
	</div>

	<div class="rt-row" role="tablist" aria-label="Фільтр семестру" data-testid="ratings-semester-tabs">
		{#each [
			{ id: 1, label: 'I сем.' },
			{ id: 2, label: 'II сем.' },
			{ id: 'year', label: 'За рік' }
		] as item (item.id)}
			<button
				type="button"
				role="tab"
				aria-selected={semester === item.id}
				class="rt-btn"
				class:rt-btn--active={semester === item.id}
				data-testid="ratings-sem-{item.id}-tab"
				onclick={() => onSemester(item.id as Semester | 'year')}
			>{item.label}</button>
		{/each}
	</div>

	{#if store.groups.length === 0}
		<div class="rt-card" data-testid="ratings-no-groups-card">
			<p>Ви ще не вибрали жодної групи.</p>
			<button type="button" class="rt-btn rt-btn--primary" data-testid="ratings-pick-groups-btn" onclick={onEditGroups}>
				Обрати групи
			</button>
		</div>
	{:else}
		<div class="rt-stack" data-testid="ratings-groups-list">
			{#each store.groups as g (g.id)}
				<button
					type="button"
					class="rt-card"
					style="text-align:left;cursor:pointer;width:100%;margin:0;"
					data-testid="ratings-group-card-{g.code}"
					onclick={() => onOpenGroup(g)}
				>
					<div class="rt-between">
						<span class="rt-row">
							<strong style="font-size:1.1rem;">{g.code}</strong>
							{#if store.isMasterOf(g, tid)}
								<span class="rt-badge rt-badge--ok">майстер курсу</span>
							{/if}
						</span>
						<span class="rt-muted">{g.studentCount} учнів</span>
					</div>
					<p class="rt-muted" style="margin:0.35rem 0 0;">{mySubjectsIn(g) || 'Усі предмети'}</p>
				</button>
			{/each}
		</div>
	{/if}
</section>
