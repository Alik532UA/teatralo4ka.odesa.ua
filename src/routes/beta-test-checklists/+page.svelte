<script lang="ts">
	import { onDestroy } from 'svelte';
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import { localizedPath, type Pathname } from '#lib/i18n/routing';
	import { locale } from 'svelte-i18n';
	import { ui } from '#lib/controllers/ui.svelte';
	import {
		BETA_TABS,
		COVERAGE_ORDER,
		UI_TEXT,
		type Coverage,
		type Localized
	} from '#lib/data/betaChecklist';
	import {
		buildReport,
		clearMarks,
		countFresh,
		countFreshInTab,
		countStale,
		loadMarks,
		saveMarks,
		toggleMark,
		type Marks,
		type Vote
	} from '#lib/services/betaProgress';
	import BetaCheckItem from '#lib/components/beta/BetaCheckItem.svelte';

	const { data }: { data: { appVersion: string } } = $props();
	// `$derived`, а не копія: копія пропа — знімок першого значення (SC-PROP-SNAPSHOT).
	const version = $derived(data.appVersion);
	const lang = $derived(($locale as string) === 'en' ? 'en' : 'uk');
	const say = (text: Localized) => text[lang as 'uk' | 'en'];

	// `browser` guard: під prerender у Node `localStorage` запік би позначки з машини збірки.
	let marks = $state<Marks>(browser ? loadMarks() : {});
	const validTabIds = new Set(BETA_TABS.map((t) => t.id));
	function initialTab(): string {
		if (browser) {
			const raw = (page.shallow?.url ?? page.url).searchParams.get('tab');
			if (raw && validTabIds.has(raw)) return raw;
		}
		return BETA_TABS[0].id;
	}

	let activeTab = $state(initialTab());

	function selectTab(id: string) {
		activeTab = id;
		if (browser) {
			const url = new URL((page.shallow?.url ?? page.url).href);
			url.searchParams.set('tab', id);
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- повний URL разом із базовим шляхом
			goto(url.href, { state: page.state, shallow: true, replace: true });
		}
	}

	$effect(() => {
		const raw = (page.shallow?.url ?? page.url).searchParams.get('tab');
		if (raw && validTabIds.has(raw) && raw !== activeTab) {
			activeTab = raw;
		}
	});

	let reportFallback = $state('');
	let reportHint = $state('');
	let clearArmed = $state(false);

	const tab = $derived(BETA_TABS.find((t) => t.id === activeTab) ?? BETA_TABS[0]);
	const screens = $derived(tab.routes.filter((route) => !route.includes('[')));
	// `ResolvedPathname` задовольняє `no-navigation-without-resolve`; кінцевий `/` через `trailingSlash: 'always'`.
	const screenHref = (route: string): ResolvedPathname =>
		localizedPath((route.endsWith('/') ? route : `${route}/`) as Pathname, lang);
	const screenTid = (route: string) => route.replace(/^\/|\/$/g, '').replace(/\//g, '-') || 'root';

	const groups = $derived(
		COVERAGE_ORDER.map((level: Coverage) => ({
			level,
			checks: tab.checks.filter((c) => c.coverage === level)
		})).filter((g) => g.checks.length > 0)
	);

	const total = $derived(BETA_TABS.reduce((n, t) => n + t.checks.length, 0));
	const fresh = $derived(countFresh(marks, version));
	const staleTotal = $derived(countStale(marks, version));

	function vote(id: string, value: Vote) {
		marks = toggleMark(marks, id, value, version);
		saveMarks(marks);
	}

	async function copyReport() {
		const text = buildReport(marks, {
			version,
			nowIso: new Date().toISOString(),
			userAgent: navigator.userAgent,
			lang,
			theme: ui.theme
		});
		try {
			if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
			await navigator.clipboard.writeText(text);
			reportFallback = '';
			reportHint = say(UI_TEXT.reportCopied);
		} catch {
			reportFallback = text;
			reportHint = say(UI_TEXT.reportFallback);
		}
	}

	let armTimer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(armTimer));

	function doClear() {
		if (!clearArmed) {
			clearArmed = true;
			clearTimeout(armTimer);
			armTimer = setTimeout(() => (clearArmed = false), 5000);
			return;
		}
		clearTimeout(armTimer);
		clearMarks();
		marks = {};
		clearArmed = false;
		reportFallback = '';
		reportHint = '';
	}
</script>

<svelte:head>
	<title>{say(UI_TEXT.pageTitle)}</title>
</svelte:head>

<section class="beta" data-testid="beta-page-section">
	<a class="back" href={resolve('/')} data-testid="beta-home-link">← {say(UI_TEXT.backHome)}</a>

	<h1 data-testid="beta-page-title">{say(UI_TEXT.pageTitle)}</h1>
	<p class="intro" data-testid="beta-intro-text">{say(UI_TEXT.intro)}</p>

	<p class="progress">
		{say(UI_TEXT.progress)}:
		<strong data-testid="beta-progress-value">{fresh} / {total}</strong>
		<span class="version" data-testid="beta-version-text">({version})</span>
		{#if staleTotal > 0}
			<span class="stale-total" data-testid="beta-stale-count">
				{say(UI_TEXT.staleTotal).replace('{n}', String(staleTotal))}
			</span>
		{/if}
	</p>

	<nav class="tabs" aria-label={say(UI_TEXT.pageTitle)}>
		{#each BETA_TABS as t (t.id)}
			{@const tabDone = countFreshInTab(marks, version, t.checks)}
			<button
				type="button"
				class="tab"
				class:active={t.id === activeTab}
				aria-current={t.id === activeTab ? 'true' : undefined}
				data-testid="beta-tab-{t.id}-btn"
				onclick={() => selectTab(t.id)}
			>
				{say(t.title)}
				<span class="tab-count" data-testid="beta-tab-{t.id}-progress-text">
					{tabDone.done}/{tabDone.total}
				</span>
			</button>
		{/each}
	</nav>

	{#if screens.length > 0}
		<div class="screens" data-sveltekit-preload-data="off">
			<span class="screens-title">{say(UI_TEXT.screens)}</span>
			<div class="screens-list">
				{#each screens as route (route)}
					<a
						class="screen"
						href={screenHref(route)}
						data-testid="beta-screen-{screenTid(route)}-link"
					>
						{route}
					</a>
				{/each}
			</div>
		</div>
	{/if}

	{#if groups.length === 0}
		<p class="empty-tab" data-testid="beta-empty-text">{say(UI_TEXT.emptyTab)}</p>
	{/if}

	{#each groups as group, levelIndex (group.level)}
		<section class="level" data-testid="beta-level-{group.level}-section">
			<h2 class="level-title">
				{say(UI_TEXT.levels[group.level])}
				<span class="level-count">{group.checks.length}</span>
			</h2>
			<p class="level-hint">{say(UI_TEXT.levelHints[group.level])}</p>

			<ol
				class="checks"
				start={groups.slice(0, levelIndex).reduce((n, g) => n + g.checks.length, 0) + 1}
			>
				{#each group.checks as check (check.id)}
					<BetaCheckItem
						{check}
						mark={marks[check.id]}
						{version}
						{say}
						lang={lang as 'uk' | 'en'}
						onVote={vote}
					/>
				{/each}
			</ol>
		</section>
	{/each}

	<div class="actions">
		<button type="button" class="primary" data-testid="beta-report-btn" onclick={copyReport}>
			{say(UI_TEXT.report)}
		</button>
		<button
			type="button"
			class="danger"
			class:armed={clearArmed}
			data-testid="beta-clear-btn"
			onclick={doClear}
		>
			{clearArmed ? say(UI_TEXT.clearConfirm) : say(UI_TEXT.clear)}
		</button>
	</div>

	{#if reportHint && !reportFallback}
		<p class="report-hint" data-testid="beta-report-hint">{reportHint}</p>
	{/if}
	{#if reportHint && reportFallback}
		<p class="report-hint" data-testid="beta-report-failed-hint">{reportHint}</p>
	{/if}

	{#if reportFallback}
		<textarea
			class="report-input"
			readonly
			rows="12"
			data-testid="beta-report-input"
			value={reportFallback}
		></textarea>
	{/if}
</section>

<style>
	.beta {
		max-width: min(72rem, 100%);
		margin: 0 auto;
		padding: clamp(1rem, 3vw, 2.5rem);
		color: var(--text-main);
	}
	h1 {
		color: var(--text-title);
		font-size: clamp(1.5rem, 4vw, 2.25rem);
		margin: 0 0 0.75rem;
	}
	.intro {
		max-width: 60ch;
		color: var(--text-muted);
		line-height: 1.6;
	}
	.progress {
		margin: 1.25rem 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.version,
	.stale-total {
		color: var(--text-muted);
	}
	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 1.5rem;
	}
	.tab {
		min-height: 44px;
		padding: 0.5rem 1rem;
		border: 2px solid var(--border-main);
		border-radius: 0.5rem;
		background: var(--bg-surface);
		color: var(--text-main);
		cursor: pointer;
		font: inherit;
	}
	.tab.active {
		border-color: var(--accent-primary);
		background: var(--accent-primary);
		color: var(--text-on-accent);
		font-weight: 600;
	}
	.tab-count {
		margin-inline-start: 0.4rem;
		font-size: 0.8rem;
		opacity: 0.8;
		font-variant-numeric: tabular-nums;
	}
	.screens {
		margin-bottom: 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.screens-title,
	.level-hint,
	.empty-tab {
		font-size: 0.85rem;
		color: var(--text-muted);
	}
	.level-hint { margin: 0 0 0.75rem; }
	.empty-tab { font-style: italic; margin: 1.5rem 0; }
	.screens-list { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.screen {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		padding: 0.4rem 0.85rem;
		border: 1px solid var(--border-main);
		border-radius: 0.5rem;
		background: var(--bg-surface);
		color: var(--text-main);
		text-decoration: none;
		font-family: monospace;
		font-size: 0.85rem;
		cursor: pointer;
	}
	.level-count {
		margin-inline-start: 0.4rem;
		padding: 0.05rem 0.4rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 999px;
		font-size: 0.75rem;
		font-variant-numeric: tabular-nums;
	}
	.back {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		margin-bottom: 0.25rem;
		color: var(--text-muted);
		text-decoration: none;
	}
	.level { margin-bottom: 2rem; }
	.level-title {
		font-size: 1rem;
		color: var(--text-muted);
		text-transform: none;
		margin: 0 0 0.25rem;
	}
	.checks {
		list-style: decimal;
		padding-left: 1.5rem;
		margin: 0;
		display: grid;
		gap: 1rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 2rem;
	}
	.actions button {
		min-height: 44px;
		padding: 0.5rem 1.25rem;
		border-radius: 0.5rem;
		border: 2px solid var(--border-main);
		background: var(--bg-surface);
		color: var(--text-main);
		cursor: pointer;
		font: inherit;
	}
	.actions .primary {
		border-color: var(--accent-primary);
		background: var(--accent-primary);
		color: var(--text-on-accent);
		font-weight: 600;
	}
	.actions .danger { border-color: var(--warning-color); }
	.actions .danger.armed { border-width: 3px; font-weight: 700; }
	.report-hint { margin-top: 1rem; color: var(--accent-text); }
	.report-input {
		width: 100%;
		margin-top: 0.75rem;
		padding: 0.75rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 0.5rem;
		background: var(--bg-surface);
		color: var(--text-main);
		font-family: monospace;
		font-size: 0.8rem;
	}
</style>
