<script lang="ts">
	import { Check } from '@lucide/svelte';
	import type { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import {
		TELEGRAM_HANDLE,
		TELEGRAM_HOWTO,
		TELEGRAM_URL,
		buildReadyMessage,
		isReadyInputComplete,
		tidy
	} from '#lib/data/teacherGuide';
	import GuideBack from './GuideBack.svelte';

	let { guide }: { guide: TeacherGuideController } = $props();

	const role = $derived(guide.state.role ?? 'teacher');
	const input = $derived({ surname: guide.surname, groups: guide.groups, role });
	const ready = $derived(isReadyInputComplete(input));
	const message = $derived(ready ? buildReadyMessage(input) : '');

	let hint = $state('');
	let copied = $state(false);
	let box: HTMLTextAreaElement | undefined = $state();
	let surnameField: HTMLInputElement | undefined = $state();
	let groupsField: HTMLInputElement | undefined = $state();
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => () => clearTimeout(timer));

	async function copy() {
		try {
			if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
			await navigator.clipboard.writeText(message);
			hint = 'Скопійовано. Тепер відкрийте чат і вставте текст.';
			copied = true;
			clearTimeout(timer);
			timer = setTimeout(() => (copied = false), 5000);
		} catch {
			// Буфер недоступний (інший браузер, не HTTPS): виділяємо текст, щоб скопіювати вручну.
			box?.focus();
			box?.select();
			hint = 'Не вдалося скопіювати. Текст виділено: натисніть Ctrl+C.';
		}
	}

	/** Кнопка натискається завжди; якщо полів ще бракує, веде до першого порожнього. */
	function copyOrExplain() {
		if (ready) {
			void copy();
			return;
		}
		const emptySurname = tidy(guide.surname).length === 0;
		hint = emptySurname ? 'Спершу впишіть прізвище.' : 'Спершу впишіть свої групи.';
		(emptySurname ? surnameField : groupsField)?.focus();
	}
</script>

<section class="tg-step" data-testid="teacher-guide-report-section">
	<h2 id="teacher-guide-step-title" tabindex="-1">Напишіть Аліку, що все заповнено</h2>
	<p class="tg-lead">У повідомленні обов’язково має бути слово «все». Текст складе сторінка.</p>

	<label class="field">
		<span>Прізвище</span>
		<input
			type="text"
			bind:this={surnameField}
			bind:value={guide.surname}
			autocomplete="family-name"
			data-testid="teacher-guide-report-surname-input"
		/>
	</label>
	<label class="field">
		<span>Ваші групи (через кому)</span>
		<input
			type="text"
			bind:this={groupsField}
			bind:value={guide.groups}
			placeholder="2Т-4, 6Т-17"
			data-testid="teacher-guide-report-groups-input"
		/>
	</label>

	<label class="field">
		<span>Повідомлення</span>
		<textarea
			bind:this={box}
			readonly
			rows="5"
			value={message}
			placeholder="Впишіть прізвище й групи: тут з’явиться готовий текст."
			data-testid="teacher-guide-report-message-input"
		></textarea>
	</label>

	<!-- Дві дії по черзі: спершу скопіювати, потім відкрити чат і вставити. -->
	<div class="tg-choices">
		<button
			type="button"
			class="tg-btn tg-btn--primary"
			aria-disabled={ready ? undefined : 'true'}
			data-testid="teacher-guide-report-copy-btn"
			onclick={copyOrExplain}
		>
			{#if copied}
				<Check size={18} aria-hidden="true" /><span>Скопійовано</span>
			{:else}
				<span class="num" aria-hidden="true">1</span><span>Скопіювати повідомлення</span>
			{/if}
		</button>
		<a
			class="tg-btn"
			href={TELEGRAM_URL}
			target="_blank"
			rel="external noopener noreferrer"
			data-testid="teacher-guide-report-telegram-link"
		>
			<span class="num" aria-hidden="true">2</span><span>Відкрити чат у Telegram</span>
		</a>
	</div>
	{#if hint}
		<p class="tg-status" role="status" data-testid="teacher-guide-report-copy-hint">{hint}</p>
	{/if}

	<details class="tg-more">
		<summary data-testid="teacher-guide-report-howto-toggle">
			Як написати в особисті ({TELEGRAM_HANDLE})
		</summary>
		<ol class="tg-list" data-testid="teacher-guide-report-howto-list">
			{#each TELEGRAM_HOWTO as line (line)}
				<li>{line}</li>
			{/each}
		</ol>
	</details>

	<p class="tg-note" data-testid="teacher-guide-report-after-text">
		{#if role === 'master'}
			Після повідомлення Алік протягом доби зробить табелі вашої групи.
		{:else}
			Табелі групи Алік зробить, коли майстер курсу напише, що вся таблиця заповнена.
		{/if}
	</p>

	<div class="tg-actions">
		<GuideBack {guide} step="report" />
	</div>
</section>

<style>
	.field {
		display: grid;
		gap: 0.3rem;
	}
	.field span {
		color: var(--text-muted);
		font-size: 0.9rem;
	}
	input,
	textarea {
		width: 100%;
		min-height: 44px;
		padding: 0.5rem 0.75rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 0.5rem;
		background: var(--bg-surface);
		color: var(--text-main);
		font: inherit;
	}
	/* Номер дії: двійка стоїть перед «Відкрити чат», щоб порядок був видно без слів. */
	.num {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: var(--radius-full);
		background: color-mix(in srgb, currentColor 18%, transparent);
		font-size: 0.85rem;
		font-weight: 700;
	}
</style>
