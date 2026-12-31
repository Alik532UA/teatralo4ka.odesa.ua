<script lang="ts">
	import type { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import type { Experience } from '#lib/data/teacherGuideFlow';

	let { guide }: { guide: TeacherGuideController } = $props();

	// Однакові кнопки без «головної»: жодна відповідь не правильніша за іншу.
	// Вибрана раніше підсвічується, коли викладач повертається на цей крок.
	const OPTIONS: readonly { id: Experience; label: string }[] = [
		{ id: 'yes', label: 'Так, заповнював(ла)' },
		{ id: 'no', label: 'Ні, вперше' },
		{ id: 'unknown', label: 'Не знаю, що це таке' }
	];
</script>

<section class="tg-step" data-testid="teacher-guide-start-section">
	<h2 id="teacher-guide-step-title" tabindex="-1">Ви вже заповнювали рейтингові таблиці оцінок?</h2>
	<div class="tg-choices">
		{#each OPTIONS as option (option.id)}
			<button
				type="button"
				class="tg-btn"
				aria-pressed={guide.state.experience === option.id}
				data-testid="teacher-guide-start-{option.id}-btn"
				onclick={() => guide.answerStart(option.id)}
			>
				{option.label}
			</button>
		{/each}
	</div>
</section>
