<script lang="ts">
	import { ArrowRight } from '@lucide/svelte';
	import type { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import { REMINDERS, SHOWN_VIDEOS, TEST_LINKS } from '#lib/data/teacherGuide';
	import GuideBack from './GuideBack.svelte';
	import GuideInstruction from './GuideInstruction.svelte';
	import GuideLinkCard from './GuideLinkCard.svelte';
	import GuideReturnHint from './GuideReturnHint.svelte';
	import GuideVideo from './GuideVideo.svelte';

	let { guide }: { guide: TeacherGuideController } = $props();
</script>

<section class="tg-step" data-testid="teacher-guide-remind-section">
	<h2 id="teacher-guide-step-title" tabindex="-1">Коротко, як заповнювати</h2>

	<ul class="tg-list" data-testid="teacher-guide-remind-list">
		{#each REMINDERS as reminder (reminder)}
			<li>{reminder}</li>
		{/each}
	</ul>

	<GuideInstruction scope="remind" />

	<details class="tg-more">
		<summary data-testid="teacher-guide-remind-test-toggle">Потренуватися на тестових таблицях</summary>
		<ul class="tg-cards">
			{#each TEST_LINKS as link (link.id)}
				<li><GuideLinkCard {link} scope="remind" /></li>
			{/each}
		</ul>
		<GuideReturnHint />
	</details>

	<details class="tg-more">
		<summary data-testid="teacher-guide-remind-videos-toggle">
			Подивитися відео ({SHOWN_VIDEOS.length})
		</summary>
		<div class="videos">
			{#each SHOWN_VIDEOS as video (video.id)}
				<GuideVideo {video} />
			{/each}
		</div>
	</details>

	<div class="tg-actions">
		<GuideBack {guide} step="remind" />
		<button
			type="button"
			class="tg-btn tg-btn--primary"
			data-testid="teacher-guide-remind-fill-btn"
			onclick={() => guide.goTo('fill')}
		>
			<span>Перейти до заповнення</span><ArrowRight size={16} aria-hidden="true" />
		</button>
	</div>
</section>

<style>
	.videos {
		display: grid;
		gap: 1rem;
		margin-top: 0.5rem;
	}
</style>
