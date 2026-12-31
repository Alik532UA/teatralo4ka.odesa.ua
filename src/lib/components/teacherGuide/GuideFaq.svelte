<script lang="ts">
	import { TELEGRAM_HANDLE, TELEGRAM_URL } from '#lib/data/teacherGuide';
	import { FAQ } from '#lib/data/teacherGuideInstructions';
	import GuideAccessForm from './GuideAccessForm.svelte';

	// Форму (важка рамка Google) вантажимо лише після того, як людина її відкрила.
	let formOpen = $state(false);
</script>

<ul class="faq" data-testid="teacher-guide-faq-list">
	{#each FAQ as item (item.id)}
		<li data-testid="teacher-guide-faq-{item.id}-item">
			<details class="tg-more">
				<summary>{item.question}</summary>
				<div class="answer">
					<p>{item.answer}</p>
					{#if item.telegram}
						<p>
							<a
								class="tg-link"
								href={TELEGRAM_URL}
								target="_blank"
								rel="external noopener noreferrer"
								data-testid="teacher-guide-faq-{item.id}-link"
							>Написати Аліку в Telegram ({TELEGRAM_HANDLE})</a>
						</p>
					{/if}
					{#if item.accessForm}
						<details
							class="tg-more"
							ontoggle={(event) => (formOpen = event.currentTarget.open)}
						>
							<summary data-testid="teacher-guide-faq-access-toggle">Відкрити форму заявки</summary>
							{#if formOpen}<GuideAccessForm />{/if}
						</details>
					{/if}
				</div>
			</details>
		</li>
	{/each}
</ul>

<style>
	.faq {
		display: grid;
		gap: 0.25rem;
		margin: 0.25rem 0 0;
		padding: 0;
		list-style: none;
	}
	.answer {
		display: grid;
		gap: 0.5rem;
		padding: 0 0 0.5rem 0.75rem;
		border-left: 2px solid var(--border-main);
		line-height: 1.5;
	}
	.answer p {
		margin: 0;
	}
</style>
