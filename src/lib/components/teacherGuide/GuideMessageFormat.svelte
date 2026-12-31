<script lang="ts">
	import { TELEGRAM_HANDLE, TELEGRAM_URL } from '#lib/data/teacherGuide';
	import {
		ART_EXAMPLE,
		ART_RULES,
		MESSAGE_COLUMNS,
		MESSAGE_EXAMPLES,
		MESSAGE_INTRO,
		MESSAGE_RULES,
		type MessageExample
	} from '#lib/data/teacherGuideInstructions';
</script>

{#snippet example(item: MessageExample)}
	<div class="example" data-testid="teacher-guide-message-{item.id}-card">
		<strong>{item.title}</strong>
		<pre>{item.lines.join('\n')}</pre>
	</div>
{/snippet}

<div class="format" data-testid="teacher-guide-message-section">
	<p class="tg-lead" data-testid="teacher-guide-message-intro-text">
		{MESSAGE_INTRO}
		<a
			class="tg-link"
			href={TELEGRAM_URL}
			target="_blank"
			rel="external noopener noreferrer"
			data-testid="teacher-guide-message-telegram-link"
		>{TELEGRAM_HANDLE}</a>
	</p>

	<ul class="tg-list" data-testid="teacher-guide-message-rules-list">
		{#each MESSAGE_RULES as rule (rule)}<li>{rule}</li>{/each}
	</ul>

	<p class="tg-lead"><strong>Що писати в рядку учня:</strong></p>
	<ul class="tg-list" data-testid="teacher-guide-message-columns-list">
		{#each MESSAGE_COLUMNS as col (col.id)}
			<li><strong>{col.who}:</strong> {col.columns}.</li>
		{/each}
	</ul>

	{#each MESSAGE_EXAMPLES as item (item.id)}{@render example(item)}{/each}

	<p class="tg-lead"><strong>Художнє відділення</strong></p>
	<ul class="tg-list" data-testid="teacher-guide-message-art-list">
		{#each ART_RULES as rule (rule)}<li>{rule}</li>{/each}
	</ul>
	{@render example(ART_EXAMPLE)}
</div>

<style>
	.format {
		display: grid;
		gap: 0.75rem;
		margin-top: 0.5rem;
	}
	.example {
		display: grid;
		gap: 0.3rem;
	}
	pre {
		margin: 0;
		padding: 0.6rem 0.8rem;
		overflow-x: auto;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 0.5rem;
		background: var(--bg-surface);
		color: var(--text-main);
		font: inherit;
		font-size: 0.9rem;
		line-height: 1.5;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
