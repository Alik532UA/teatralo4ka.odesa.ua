<script lang="ts">
	import { TriangleAlert } from '@lucide/svelte';
	import { t } from 'svelte-i18n';
	import type { SubmissionTeacherEntry } from '#lib/schemas/submissions';
	import { splitSubjects, teacherSubjectOptions } from '#lib/utils/teacherSubjects';

	interface Props {
		teacher: SubmissionTeacherEntry;
		isMaster: boolean;
		index: number;
		onChange: (subject: string) => void;
	}

	let { teacher, isMaster, index, onChange }: Props = $props();

	const options = $derived(teacherSubjectOptions(teacher.id, isMaster));
	const chosen = $derived(splitSubjects(teacher.subject));

	/** Предметів від одного викладача буває кілька, тож кнопка додає й прибирає. */
	function toggle(subject: string) {
		const next = chosen.includes(subject)
			? chosen.filter((s) => s !== subject)
			: [...chosen, subject];
		onChange(next.join(', '));
	}
</script>

{#if isMaster}
	<p class="subject-warning" role="alert" data-testid="gq-teacher-{index}-master-status">
		<TriangleAlert size={15} aria-hidden="true" />
		<span>{$t('questionnaire.teacherIsMaster')}</span>
	</p>
{/if}
{#if options.length > 0}
	{#if options.length > 1 || chosen.length === 0}
		<span class="subject-label" class:subject-label--empty={chosen.length === 0 && !isMaster}>
			{chosen.length === 0 ? $t('questionnaire.teacherPickSubject') : $t('questionnaire.teacherChangeSubject')}
		</span>
	{/if}
	<div class="gq__chips gq__chips--compact subject-chips">
		{#each options as subject, i (subject)}
			<button
				type="button"
				class="gq__chip"
				class:is-selected={chosen.includes(subject)}
				aria-pressed={chosen.includes(subject)}
				onclick={() => toggle(subject)}
				data-testid="gq-teacher-{index}-subject-{i}-btn"
			>{subject}</button>
		{/each}
	</div>
{/if}

<style>
	.subject-chips,
	.subject-label,
	.subject-warning { grid-column: 1 / -1; }
	.subject-label { font-size: 0.8rem; font-weight: 600; opacity: 0.8; }
	.subject-label--empty { color: var(--accent-text); opacity: 1; }
	.subject-warning {
		display: flex;
		gap: 0.4rem;
		align-items: flex-start;
		margin: 0;
		padding: 0.45rem 0.6rem;
		border: var(--hairline-width) solid var(--warning-color, light-dark(#b45309, #f59e0b));
		border-radius: 0.55rem;
		font-size: 0.8rem;
		line-height: 1.35;
	}
	.subject-warning :global(svg) { flex: none; color: var(--warning-color, light-dark(#b45309, #f59e0b)); }
</style>
