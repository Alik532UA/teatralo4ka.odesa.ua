<script lang="ts">
	import { UI_TEXT, type BetaCheck, type Localized } from '#lib/data/betaChecklist';
	import { isStale, type Mark, type Vote } from '#lib/services/betaProgress';

	interface Props {
		check: BetaCheck;
		mark: Mark | undefined;
		version: string;
		say: (text: Localized) => string;
		lang: 'uk' | 'en';
		onVote: (id: string, value: Vote) => void;
	}

	let { check, mark, version, say, lang, onVote }: Props = $props();
	// Kebab-case для `data-testid` (`TESTID-AND-NAMING`: `_` у `id` → `-`).
	const tid = $derived(check.id.replace(/_/g, '-'));
</script>

<li
	class="check"
	class:vote-fail={mark?.vote === 'fail'}
	class:vote-unclear={mark?.vote === 'unclear'}
	class:vote-ok={mark?.vote === 'ok'}
	class:vote-skip={mark?.vote === 'skip'}
	data-testid="beta-check-{tid}-item"
>
	<p class="category" data-testid="beta-check-{tid}-category-text">
		{say(check.category)}
	</p>
	<p class="text" data-testid="beta-check-{tid}-text">{say(check.text)}</p>

	{#if check.steps}
		<ol
			class="steps"
			aria-label={say(UI_TEXT.stepsLabel)}
			data-testid="beta-check-{tid}-list"
		>
			{#each check.steps[lang] as step, i (`${check.id}-step-${i}`)}
				<li>{step}</li>
			{/each}
		</ol>
	{/if}

	{#if check.coverage === 'covered' && check.test}
		<p class="covered-by">{say(UI_TEXT.coveredBy)}: <code>{check.test}</code></p>
	{/if}

	<div class="votes">
		{#each ['ok', 'fail', 'unclear', 'skip'] as const as value (value)}
			<button
				type="button"
				class="vote vote-{value}"
				class:picked={mark?.vote === value}
				aria-pressed={mark?.vote === value}
				data-testid="beta-vote-{tid}-{value}-btn"
				onclick={() => onVote(check.id, value)}
			>
				{say(UI_TEXT.votes[value])}
			</button>
		{/each}
	</div>

	{#if isStale(mark, version)}
		<p class="stale" data-testid="beta-check-{tid}-stale-hint">
			{say(UI_TEXT.stale)}: {mark?.version ?? ''}
		</p>
	{/if}
</li>

<style>
	.check {
		color-scheme: light dark;
		--vote-fail: light-dark(#dc2626, #ef4444);
		--vote-unclear: light-dark(#b45309, #fbbf24);
		--vote-ok: light-dark(#15803d, #22c55e);
		--vote-skip: light-dark(#0284c7, #38bdf8);

		background: var(--bg-card);
		border: 2px solid var(--border-main);
		border-radius: 0.75rem;
		padding: clamp(0.75rem, 2vw, 1.25rem);
		box-shadow: var(--shadow-main);
		transition: border-color 0.15s ease;
	}

	.check.vote-fail { border-color: var(--vote-fail); }
	.check.vote-unclear { border-color: var(--vote-unclear); }
	.check.vote-ok { border-color: var(--vote-ok); }
	.check.vote-skip { border-color: var(--vote-skip); }

	.category {
		margin: 0 0 0.25rem;
		font-size: 0.85rem;
		color: var(--accent-text);
		font-weight: 600;
	}

	.text {
		margin: 0 0 0.75rem;
		line-height: 1.6;
	}

	.steps {
		margin: 0 0 0.75rem;
		padding-left: 1.25rem;
		font-size: 0.88rem;
		line-height: 1.5;
		color: var(--text-muted);
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.covered-by {
		margin: 0 0 0.75rem;
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.votes {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.vote {
		min-height: 44px;
		min-width: 44px;
		padding: 0.4rem 0.9rem;
		border: 2px solid var(--border-main);
		border-radius: 0.5rem;
		background: var(--bg-surface);
		color: var(--text-main);
		cursor: pointer;
		font: inherit;
		transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
	}

	.vote-ok { background: color-mix(in srgb, var(--bg-surface), var(--vote-ok) 8%); border-color: color-mix(in srgb, var(--border-main), var(--vote-ok) 35%); }
	.vote-ok:hover { background: color-mix(in srgb, var(--bg-surface), var(--vote-ok) 14%); border-color: var(--vote-ok); }

	.vote-fail { background: color-mix(in srgb, var(--bg-surface), var(--vote-fail) 8%); border-color: color-mix(in srgb, var(--border-main), var(--vote-fail) 35%); }
	.vote-fail:hover { background: color-mix(in srgb, var(--bg-surface), var(--vote-fail) 14%); border-color: var(--vote-fail); }

	.vote-unclear { background: color-mix(in srgb, var(--bg-surface), var(--vote-unclear) 8%); border-color: color-mix(in srgb, var(--border-main), var(--vote-unclear) 35%); }
	.vote-unclear:hover { background: color-mix(in srgb, var(--bg-surface), var(--vote-unclear) 14%); border-color: var(--vote-unclear); }

	.vote-skip { background: color-mix(in srgb, var(--bg-surface), var(--vote-skip) 8%); border-color: color-mix(in srgb, var(--border-main), var(--vote-skip) 35%); }
	.vote-skip:hover { background: color-mix(in srgb, var(--bg-surface), var(--vote-skip) 14%); border-color: var(--vote-skip); }

	.vote.picked {
		border-width: 4px;
		font-weight: 700;
	}

	.vote-ok.picked { border-color: var(--vote-ok); color: var(--vote-ok); background: color-mix(in srgb, var(--bg-surface), var(--vote-ok) 18%); }
	.vote-fail.picked { border-color: var(--vote-fail); color: var(--vote-fail); background: color-mix(in srgb, var(--bg-surface), var(--vote-fail) 18%); }
	.vote-unclear.picked { border-color: var(--vote-unclear); color: var(--vote-unclear); background: color-mix(in srgb, var(--bg-surface), var(--vote-unclear) 18%); }
	.vote-skip.picked { border-color: var(--vote-skip); color: var(--vote-skip); background: color-mix(in srgb, var(--bg-surface), var(--vote-skip) 18%); }

	.stale {
		margin: 0.5rem 0 0;
		font-size: 0.8rem;
		color: var(--warning-color);
	}
</style>
