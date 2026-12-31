<script lang="ts">
	import { ArrowLeft } from '@lucide/svelte';
	import type { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import type { GuideStep } from '#lib/data/teacherGuideFlow';

	/** `step` лише для ідентифікатора тесту: куди вести, вирішує `guide.back()`. */
	let { guide, step }: { guide: TeacherGuideController; step: GuideStep } = $props();
</script>

<button
	type="button"
	class="tg-btn tg-btn--ghost"
	data-testid="teacher-guide-{step}-back-btn"
	onclick={() => guide.back()}
>
	<ArrowLeft size={16} aria-hidden="true" /><span>Назад</span>
</button>
