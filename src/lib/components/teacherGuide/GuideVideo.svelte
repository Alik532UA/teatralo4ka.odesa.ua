<script lang="ts">
	import { Play } from '@lucide/svelte';
	import type { GuideVideo } from '#lib/data/teacherGuide';
	import { parseVideoUrl } from '#lib/utils/videoEmbed';

	interface Props {
		video: GuideVideo;
		/** Показати галочку «переглянув(ла)»; без неї відео лише для нагадування. */
		selectable?: boolean;
		checked?: boolean;
		onToggle?: (id: string) => void;
	}

	let { video, selectable = false, checked = false, onToggle }: Props = $props();

	// Плеєр вантажиться лише після натискання: чотири відео одразу — це чотири
	// важкі рамки YouTube на сторінці, яку відкривають із телефона.
	let playing = $state(false);
	const info = $derived(parseVideoUrl(`https://www.youtube.com/watch?v=${video.youtubeId}`));
	const title = $derived(`${video.number}. ${video.title}`);
</script>

<article class="video" data-testid="teacher-guide-video-{video.id}-card">
	<h3>
		{title}
		<span class="time">({video.duration})</span>
	</h3>

	<div class="frame">
		{#if playing && info?.embedUrl}
			<iframe
				src="{info.embedUrl}?autoplay=1&rel=0"
				{title}
				allow="autoplay; encrypted-media; fullscreen"
				allowfullscreen
				referrerpolicy="strict-origin-when-cross-origin"
			></iframe>
		{:else}
			<button
				type="button"
				class="poster"
				aria-label="Відтворити відео: {title}"
				data-testid="teacher-guide-video-{video.id}-btn"
				onclick={() => (playing = true)}
			>
				{#if info?.posterUrl}
					<img src={info.posterUrl} alt="" width="480" height="360" loading="lazy" />
				{/if}
				<span class="play" aria-hidden="true"><Play size={28} /></span>
			</button>
		{/if}
	</div>

	{#if selectable}
		<label class="tg-check">
			<input
				type="checkbox"
				{checked}
				data-testid="teacher-guide-video-{video.id}-checkbox"
				onchange={() => onToggle?.(video.id)}
			/>
			<span>Переглянув(ла) це відео</span>
		</label>
	{/if}
</article>

<style>
	.video {
		display: grid;
		gap: 0.5rem;
		padding: 1rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 0.5rem;
		background: var(--bg-card);
	}
	h3 {
		margin: 0;
		color: var(--text-title);
		font-size: 1rem;
	}
	.time {
		color: var(--text-muted);
		font-weight: 400;
	}
	.frame {
		position: relative;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: 0.5rem;
		background: var(--bg-surface);
	}
	.frame iframe,
	.poster,
	.poster img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
	}
	.poster {
		padding: 0;
		background: none;
		cursor: pointer;
	}
	.poster img {
		object-fit: cover;
	}
	.play {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		color: var(--text-on-accent);
	}
	.play :global(svg) {
		box-sizing: content-box;
		padding: 1rem;
		border-radius: 999px;
		background: var(--accent-primary);
	}
</style>
