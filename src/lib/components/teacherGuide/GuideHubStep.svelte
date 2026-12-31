<script lang="ts">
	import type { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import GuideBack from './GuideBack.svelte';

	let { guide }: { guide: TeacherGuideController } = $props();
</script>

<section class="tg-step" data-testid="teacher-guide-hub-section">
	<h2 id="teacher-guide-step-title" tabindex="-1">Що потрібно?</h2>
	<div class="tg-choices">
		<button
			type="button"
			class="tg-btn"
			data-testid="teacher-guide-hub-remind-btn"
			onclick={() => guide.goTo('remind')}
		>
			Нагадати, як заповнювати
		</button>
		<button
			type="button"
			class="tg-btn tg-btn--primary"
			data-testid="teacher-guide-hub-fill-btn"
			onclick={() => guide.goTo('fill')}
		>
			Перейти до заповнення
		</button>
	</div>
	<div class="tg-actions">
		<GuideBack {guide} step="hub" />
	</div>
</section>
