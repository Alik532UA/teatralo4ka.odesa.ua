<script lang="ts">
	import { t } from 'svelte-i18n';
	import {
		BookHeart,
		Drama,
		FileText,
		GraduationCap,
		Newspaper,
		School,
		Sparkles,
		Spotlight,
		Theater,
		User,
		Users
	} from '@lucide/svelte';
	import { highlightMatchParts, searchKindKey, type SearchHit, type SearchKind } from '#lib/utils/siteSearch';

	interface Props {
		hit: SearchHit;
		query: string;
	}

	let { hit, query }: Props = $props();

	let failedAvatar = $state<string | null>(null);

	const showAvatar = $derived(Boolean(hit.avatar && failedAvatar !== hit.avatar));
	const isPortrait = $derived(
		hit.kind === 'master' ||
			hit.kind === 'graduate' ||
			hit.kind === 'student' ||
			hit.kind === 'expert' ||
			hit.kind === 'friend'
	);
	const titleParts = $derived(highlightMatchParts(hit.title, query));
	const secondaryText = $derived(hit.snippet || hit.subtitle || '');
	const secondaryParts = $derived(
		hit.snippet ? highlightMatchParts(hit.snippet, query) : secondaryText ? [{ text: secondaryText, match: false }] : []
	);
	const isPriorityKind = $derived(
		hit.kind === 'master' || hit.kind === 'graduate' || hit.kind === 'student'
	);

	function kindIcon(kind: SearchKind) {
		switch (kind) {
			case 'master':
				return GraduationCap;
			case 'graduate':
				return User;
			case 'student':
				return Sparkles;
			case 'expert':
			case 'festival':
				return Spotlight;
			case 'friend':
				return BookHeart;
			case 'group':
				return Users;
			case 'play':
				return Theater;
			case 'institution':
				return School;
			case 'theatre':
				return Drama;
			case 'news':
				return Newspaper;
			case 'page':
				return FileText;
			default:
				return Sparkles;
		}
	}

	const Icon = $derived(kindIcon(hit.kind));
</script>

<span
	class="search__hit-media"
	class:search__hit-media--round={isPortrait}
	class:search__hit-media--photo={showAvatar}
	aria-hidden="true"
>
	{#if showAvatar}
		<img
			class="search__hit-avatar"
			class:search__hit-avatar--portrait={isPortrait}
			src={hit.avatar}
			alt=""
			width="38"
			height="38"
			loading="lazy"
			decoding="async"
			onerror={() => {
				failedAvatar = hit.avatar ?? null;
			}}
		/>
	{:else}
		<Icon size={17} />
	{/if}
</span>

<span class="search__hit-body">
	<span class="search__hit-head">
		<span class="search__hit-title">
			{#each titleParts as part, idx (idx)}{#if part.match}<mark class="search__mark">{part.text}</mark>{:else}{part.text}{/if}{/each}
		</span>
		<span class="search__hit-kind" class:search__hit-kind--accent={isPriorityKind}>
			{$t(searchKindKey(hit.kind))}
		</span>
	</span>
	{#if secondaryParts.length > 0}
		<span class="search__hit-snippet">
			{#each secondaryParts as part, idx (idx)}{#if part.match}<mark class="search__mark">{part.text}</mark>{:else}{part.text}{/if}{/each}
		</span>
	{/if}
</span>

<style>
	.search__hit-media {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 38px;
		height: 38px;
		border-radius: 10px;
		flex-shrink: 0;
		overflow: hidden;
		background: color-mix(in srgb, var(--accent-primary), transparent 90%);
		border: var(--hairline-width) solid color-mix(in srgb, var(--accent-primary), transparent 76%);
		color: var(--accent-text);
	}

	.search__hit-media--round {
		border-radius: 50%;
	}

	.search__hit-media--photo {
		background: var(--bg-page);
		border-color: var(--border-main);
	}

	.search__hit-avatar {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.search__hit-avatar--portrait {
		object-position: center top;
	}

	.search__hit-body {
		display: flex;
		flex-direction: column;
		gap: 0.22rem;
		flex: 1;
		min-width: 0;
	}

	.search__hit-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		min-width: 0;
	}

	.search__hit-title {
		font-size: 0.94rem;
		font-weight: 700;
		line-height: 1.3;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		min-width: 0;
	}

	.search__hit-kind {
		font-size: 0.66rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		padding: 0.14rem 0.48rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--text-main), transparent 94%);
		border: var(--hairline-width) solid var(--border-main);
		color: var(--color-muted-text);
		white-space: nowrap;
		flex-shrink: 0;
	}

	.search__hit-kind--accent {
		background: color-mix(in srgb, var(--accent-primary), transparent 88%);
		border-color: color-mix(in srgb, var(--accent-primary), transparent 72%);
		color: var(--accent-text);
	}

	.search__hit-snippet {
		font-size: 0.8rem;
		line-height: 1.35;
		color: var(--color-muted-text);
		/* Два рядки — далі трикрапка: фрагмент допомагає зорієнтуватися, а не
		   заміняє саму сторінку. */
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.search__mark {
		background: color-mix(in srgb, var(--accent-primary), transparent 76%);
		color: inherit;
		border-radius: 3px;
		padding: 0 2px;
	}
</style>
