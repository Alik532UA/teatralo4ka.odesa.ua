<script lang="ts">
	import { ExternalLink } from '@lucide/svelte';
	import type { GuideLink } from '#lib/data/teacherGuide';

	/** `scope` лише для ідентифікатора тесту: той самий список показують у двох кроках. */
	let { link, scope }: { link: GuideLink; scope: 'fill' | 'remind' } = $props();
</script>

<!--
	Посилання відкривається в новій вкладці, і людина, яка не звикла до вкладок,
	боїться втратити цю сторінку. Значок і підпис для зчитувача кажуть про це
	наперед; сама сторінка нікуди не зникає.
-->
<a
	class="tg-card"
	href={link.url}
	target="_blank"
	rel="external noopener noreferrer"
	data-testid="teacher-guide-{scope}-{link.id}-link"
>
	<span class="main">
		<strong>{link.label}</strong>
		<span class="hint">{link.hint}</span>
	</span>
	<ExternalLink size={18} aria-hidden="true" />
	<span class="tg-sr-only">(відкриється в новій вкладці)</span>
</a>

<style>
	.main {
		display: grid;
		gap: 0.15rem;
	}
	.hint {
		color: var(--text-muted);
		font-size: 0.85rem;
	}
</style>
