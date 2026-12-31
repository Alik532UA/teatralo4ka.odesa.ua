<script lang="ts">
	import { ArrowRight } from '@lucide/svelte';
	import type { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import { REQUIRED_VIDEOS_MINUTES, REQUIRED_VIDEO_IDS, SHOWN_VIDEOS } from '#lib/data/teacherGuide';
	import { videosDone } from '#lib/data/teacherGuideFlow';
	import GuideBack from './GuideBack.svelte';
	import GuideConfirmModal from './GuideConfirmModal.svelte';
	import GuideVideo from './GuideVideo.svelte';

	let { guide }: { guide: TeacherGuideController } = $props();

	const done = $derived(videosDone(guide.state.watched));
	const marked = $derived(
		REQUIRED_VIDEO_IDS.filter((id) => guide.state.watched.includes(id)).length
	);
	const missing = $derived(
		SHOWN_VIDEOS.filter((v) => v.required && !guide.state.watched.includes(v.id))
	);

	let confirming = $state(false);
	let section: HTMLElement | undefined = $state();

	/** «Продовжити» натискається завжди: без галочок вона пояснює, чого бракує. */
	function next() {
		if (done) guide.continueToAccess();
		else confirming = true;
	}

	/** «Ні, повернутися до відео»: закриваємо вікно й ведемо до першої непозначеної галочки. */
	function backToVideos() {
		confirming = false;
		// Після закриття вікно саме повертає фокус на «Продовжити», тож свій ставимо трохи згодом.
		// Галочки стоять у порядку відео, тож перша непозначена і є першим недивленим.
		setTimeout(() => {
			const box = section?.querySelector<HTMLInputElement>('input[type="checkbox"]:not(:checked)');
			box?.scrollIntoView({ block: 'center' });
			box?.focus({ preventScroll: true });
		}, 0);
	}
</script>

<section class="tg-step" bind:this={section} data-testid="teacher-guide-videos-section">
	<h2 id="teacher-guide-step-title" tabindex="-1">
		Перегляньте {SHOWN_VIDEOS.length} коротких відео
	</h2>
	<p class="tg-lead" data-testid="teacher-guide-videos-lead-text">
		Близько {REQUIRED_VIDEOS_MINUTES} хвилин. Під кожним відео поставте галочку.
	</p>

	{#each SHOWN_VIDEOS as video (video.id)}
		<GuideVideo
			{video}
			selectable
			checked={guide.state.watched.includes(video.id)}
			onToggle={(id) => guide.toggleVideo(id)}
		/>
	{/each}

	<p class="tg-status" id="teacher-guide-videos-hint" data-testid="teacher-guide-videos-progress-text">
		Позначено {marked} з {REQUIRED_VIDEO_IDS.length}
	</p>

	<div class="tg-actions">
		<GuideBack {guide} step="videos" />
		<button
			type="button"
			class="tg-btn tg-btn--primary"
			aria-disabled={done ? undefined : 'true'}
			aria-describedby="teacher-guide-videos-hint"
			data-testid="teacher-guide-videos-next-btn"
			onclick={next}
		>
			<span>Продовжити</span><ArrowRight size={16} aria-hidden="true" />
		</button>
	</div>
</section>

{#if confirming}
	<GuideConfirmModal
		title="Ви переглянули кожне відео?"
		lead="Щоб піти далі, підтвердіть це. Ще не позначено:"
		items={missing.map((v) => `${v.number}. ${v.title}`)}
		actions={[
			{
				id: 'yes',
				label: 'Так, я переглянув(ла) кожне відео',
				kind: 'primary',
				run: () => {
					confirming = false;
					guide.confirmVideos();
				}
			},
			{ id: 'back', label: 'Ні, повернутися до відео', kind: 'plain', run: backToVideos }
		]}
		onClose={() => (confirming = false)}
	/>
{/if}
