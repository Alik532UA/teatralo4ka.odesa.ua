<script lang="ts">
	import type { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import GuideBack from './GuideBack.svelte';

	let { guide }: { guide: TeacherGuideController } = $props();

	// Відповідь «ні» не зберігається: після повернення на сторінку таблицю треба
	// перевірити знову, а не вважати стару відповідь.
	let incomplete = $state(false);
</script>

<section class="tg-step" data-testid="teacher-guide-check-section">
	<h2 id="teacher-guide-step-title" tabindex="-1">Перевірте всю таблицю групи</h2>
	<p class="tg-lead">
		Усі потрібні клітинки в усіх учнів заповнені? Порожнє індивідуальне заняття нормальне, якщо
		в учня його немає.
	</p>

	<div class="tg-choices">
		<button
			type="button"
			class="tg-btn tg-btn--primary"
			data-testid="teacher-guide-check-yes-btn"
			onclick={() => guide.goTo('report')}
		>
			Так, усе заповнено
		</button>
		<button
			type="button"
			class="tg-btn"
			aria-pressed={incomplete}
			data-testid="teacher-guide-check-no-btn"
			onclick={() => (incomplete = true)}
		>
			Ні, дещо порожнє
		</button>
	</div>

	{#if incomplete}
		<div class="tg-note" data-testid="teacher-guide-check-missing-text">
			<p class="para">
				Знайдіть, хто з викладачів не заповнив свій предмет, і попросіть його. За нього не
				заповнюйте.
			</p>
			<button
				type="button"
				class="tg-btn"
				data-testid="teacher-guide-check-again-btn"
				onclick={() => (incomplete = false)}
			>
				Перевірити ще раз
			</button>
		</div>
	{/if}

	<div class="tg-actions">
		<GuideBack {guide} step="check" />
	</div>
</section>

<style>
	.para {
		margin: 0 0 0.75rem;
	}
</style>
