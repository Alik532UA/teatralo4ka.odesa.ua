<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import { canRestart, progressOf } from '#lib/data/teacherGuideFlow';
	import GuideAccessStep from '#lib/components/teacherGuide/GuideAccessStep.svelte';
	import GuideCheckStep from '#lib/components/teacherGuide/GuideCheckStep.svelte';
	import GuideConfirmModal from '#lib/components/teacherGuide/GuideConfirmModal.svelte';
	import GuideFillStep from '#lib/components/teacherGuide/GuideFillStep.svelte';
	import GuideHubStep from '#lib/components/teacherGuide/GuideHubStep.svelte';
	import GuideProgress from '#lib/components/teacherGuide/GuideProgress.svelte';
	import GuideRemindStep from '#lib/components/teacherGuide/GuideRemindStep.svelte';
	import GuideReportStep from '#lib/components/teacherGuide/GuideReportStep.svelte';
	import GuideStartStep from '#lib/components/teacherGuide/GuideStartStep.svelte';
	import GuideVideosStep from '#lib/components/teacherGuide/GuideVideosStep.svelte';
	import '#lib/components/teacherGuide/teacherGuide.css';

	const guide = new TeacherGuideController();
	const step = $derived(guide.state.step);
	const progress = $derived(progressOf(guide.state));

	let restarting = $state(false);

	// Після зміни кроку сторінка гортається вгору (до степера), а фокус іде на
	// заголовок: з клавіатури й зі зчитувачем екрана інакше лишається на кнопці,
	// якої вже немає, а екран стоїть там, де була кнопка внизу довгого кроку.
	let lastStep = $state(guide.state.step);
	$effect(() => {
		const current = step;
		if (!guide.restored || current === lastStep) return;
		lastStep = current;
		void tick().then(() => {
			window.scrollTo({ top: 0 });
			document.getElementById('teacher-guide-step-title')?.focus({ preventScroll: true });
		});
	});

	onMount(() => {
		guide.restore();
		lastStep = guide.state.step;
	});
</script>

<svelte:head>
	<title>Оцінки й табелі: покроково | Одеська театральна школа</title>
</svelte:head>

<section class="guide" data-testid="teacher-guide-page-section">
	<h1 data-testid="teacher-guide-page-title">Оцінки й табелі</h1>

	<GuideProgress {progress} onSelect={(id) => guide.jumpTo(id)} />

	{#if step === 'start'}
		<GuideStartStep {guide} />
	{:else if step === 'videos'}
		<GuideVideosStep {guide} />
	{:else if step === 'access'}
		<GuideAccessStep {guide} />
	{:else if step === 'hub'}
		<GuideHubStep {guide} />
	{:else if step === 'remind'}
		<GuideRemindStep {guide} />
	{:else if step === 'fill'}
		<GuideFillStep {guide} />
	{:else if step === 'check'}
		<GuideCheckStep {guide} />
	{:else if step === 'report'}
		<GuideReportStep {guide} />
	{/if}

	<p class="footer" data-testid="teacher-guide-saved-text">
		Відповіді зберігаються в цьому браузері: можна закрити сторінку й повернутися.
		{#if canRestart(guide.state)}
			<button
				type="button"
				class="restart-btn"
				data-testid="teacher-guide-restart-btn"
				onclick={() => (restarting = true)}
			>
				Почати спочатку
			</button>
		{/if}
	</p>
</section>

{#if restarting}
	<GuideConfirmModal
		title="Почати спочатку?"
		lead="Ваші відповіді й галочки буде стерто."
		actions={[
			{ id: 'stay', label: 'Ні, лишитися тут', kind: 'primary', run: () => (restarting = false) },
			{
				id: 'restart',
				label: 'Так, почати спочатку',
				kind: 'plain',
				run: () => {
					restarting = false;
					guide.restart();
				}
			}
		]}
		onClose={() => (restarting = false)}
	/>
{/if}

<style>
	.guide {
		container-type: inline-size;
		max-width: 46rem;
		margin: 0 auto;
		padding: clamp(2rem, 6vw, 3.5rem) clamp(0.75rem, 3vw, 1rem) 2rem;
		color: var(--text-main);
	}
	h1 {
		margin: 0 0 1rem;
		color: var(--text-title);
		font-size: clamp(1.5rem, 4vw, 2.1rem);
	}
	.footer {
		margin: 1.25rem 0 0;
		color: var(--text-muted);
		font-size: 0.9rem;
		text-align: center;
	}
	.restart-btn {
		min-height: 44px;
		padding: 0.4rem 0.5rem;
		border: 0;
		background: none;
		color: var(--text-muted);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
</style>
