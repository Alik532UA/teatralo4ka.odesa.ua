<script lang="ts">
	import { ArrowRight } from '@lucide/svelte';
	import type { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import GuideAccessForm from './GuideAccessForm.svelte';
	import GuideBack from './GuideBack.svelte';

	let { guide }: { guide: TeacherGuideController } = $props();
</script>

<section class="tg-step" data-testid="teacher-guide-access-section">
	<h2 id="teacher-guide-step-title" tabindex="-1">Заявка на доступ</h2>
	<p class="tg-lead">Заповніть форму. Алік відкриє доступ, зазвичай за добу.</p>

	<GuideAccessForm />

	<div class="tg-actions">
		<GuideBack {guide} step="access" />
		<button
			type="button"
			class="tg-btn tg-btn--primary"
			data-testid="teacher-guide-access-sent-btn"
			onclick={() => guide.formSent()}
		>
			<span>Я заповнив(ла) форму</span><ArrowRight size={16} aria-hidden="true" />
		</button>
	</div>
</section>
