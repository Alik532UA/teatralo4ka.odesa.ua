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
		isStale,
		loadMarks,
		saveMarks,
		toggleMark,
		type Marks,
		type Vote
	} from '#lib/services/betaProgress';

	/**
	 * Службова сторінка для живих тестувальників (BETA-CHECKLIST-v9).
	 *
	 * Поза індексом і поза меню: `noindex` малює layout за переліком
	 * `config/hiddenRoutes.ts`, у мапі сайту її немає, у `robots.txt` стоїть
	 * `Disallow`. Це не таємниця — просто вона не для відвідувачів.
	 *
	 * ЛОКАТОР НЕСЕ ІДЕНТИФІКАТОР ПУНКТА, і це вибір ЗА правилом, а не
	 * відхилення від нього. Тут донедавна лежав запис про відхилення: канон радив
	 * `beta-check-item` та `beta-vote-ok-btn` без ідентифікатора, а на цій
	 * сторінці такі назви давали по двадцять три елементи на один локатор — при
	 * тому, що проєкт має гейт проти рантайм-дублікатів (`e2e/testid.spec.ts`).
	 * Канон 9.3 § 5.6 (`BETA-LOCATOR-PER-CHECK`, HIGH) визнав ту пораду
	 * помилковою й вимагає саме того, що зроблено тут.
	 */
	const { data }: { data: { appVersion: string } } = $props();

	// `$derived`, а не копія: копія пропа — знімок першого значення
	// (SVELTE-CORE-v9 `SC-PROP-SNAPSHOT`; `svelte-check` про це попереджає).
	const version = $derived(data.appVersion);
	const lang = $derived(($locale as string) === 'en' ? 'en' : 'uk');
	const say = (text: Localized) => text[lang as 'uk' | 'en'];

	// Читається одразу, а не в `$effect`: `$state({})` плюс `$effect`, який його
	// перезаписує, — два кроки там, де достатньо одного. Умова `browser` не
	// декоративна: Node 25 має власний `localStorage`, тож під prerender читання
	// спрацювало б і запекло в HTML позначки з МАШИНИ ЗБІРКИ.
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

	/**
	 * Локатор бере `id` пункта в kebab-case (§ 5.6, `BETA-LOCATOR-PER-CHECK`).
	 *
	 * Доти `check.id` підставлявся ЯК Є, і `common_1` давав
	 * `beta-check-common_1-item` — назву, яку TESTID-AND-NAMING § 1.2 забороняє.
	 * Обидва правила стояли в каноні, і не падало жодне: за форму `id` і за
	 * форму локатора відповідали різні перевірки, а перехід одного в друге не
	 * дивився ніхто.
	 */
	const tid = (id: string) => id.replace(/_/g, '-');

	/**
	 * Маршрути вкладки, які МОЖНА відкрити посиланням (§ 8.4).
	 *
	 * Перелік лежав у даних невикористаним: його читав лише інваріант § 5.1.
	 * Динамічні сегменти відкинуто — конкретного запису тут нема з чого взяти,
	 * а посилання в 404 гірше за його відсутність.
	 */
	const screens = $derived(tab.routes.filter((route) => !route.includes('[')));

	/**
	 * Адреса екрана — типом `ResolvedPathname`, а не викликом `resolve()`.
	 *
	 * Правило `svelte/no-navigation-without-resolve` тут стоїть ПОМИЛКОЮ, і
	 * задовольняє його саме тип значення: так у цьому проєкті вже зроблені всі
	 * обчислені адреси (`GalaxyUpdateActions`, `GraduateYears`). Викликом
	 * `resolve()` не вийде: він типізований переліком ID маршрутів, а
	 * `tab.routes` оголошені як `readonly string[]` — інакше вкладка не могла б
	 * називати маршрут із параметром, який інваріант § 5.1 звіряє з деревом
	 * `src/routes`.
	 *
	 * Кінцевий слеш додається тут: у проєкті `trailingSlash: 'always'`, і без
	 * нього кожне посилання було б зайвим редиректом.
	 */
	const screenHref = (route: string): ResolvedPathname =>
		localizedPath((route.endsWith('/') ? route : `${route}/`) as Pathname, lang);

	/** Адреса → дискримінатор локатора: `/news` → `news`, корінь → `root`. */
	const screenTid = (route: string) => route.replace(/^\/|\/$/g, '').replace(/\//g, '-') || 'root';

	/**
	 * Порядок рівнів — `manual → testable → covered`, а всередині рівня
	 * зберігається порядок оголошення: він тематичний, і сортування «як
	 * зручніше» розсипало б розділи.
	 */
	const groups = $derived(
		COVERAGE_ORDER.map((level: Coverage) => ({
			level,
			checks: tab.checks.filter((c) => c.coverage === level)
		})).filter((g) => g.checks.length > 0)
	);

	const total = $derived(BETA_TABS.reduce((n, t) => n + t.checks.length, 0));
	const fresh = $derived(countFresh(marks, version));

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

		// Запасний шлях обов'язковий (§ 6.2). `navigator.clipboard` відмовляє
		// буденно: вкладка не у фокусі, немає дозволу, сторінка не через https. У
		// такому разі звіт мусить з'явитися текстом у полі поруч — інакше кнопка
		// виглядає натиснутою, а вся робота тестувальника зникає на останньому кроці.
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

	/**
	 * Зведення знімається САМО через п'ять секунд (§ 6.3.1, `BETA-CLEAR-DISARM`).
	 *
	 * Доти кнопка лишалася зведеною до перезавантаження, тобто наступний прихід
	 * на сторінку починався з того, що між усією роботою і порожнім списком
	 * стоїть ОДНЕ натискання — і вигляд кнопки про це вже не кричав, бо людина
	 * не бачила, як вона зводилася.
	 *
	 * Таймер прибирається в `onDestroy`: піти з чеклиста одразу після натискання
	 * — звичайний шлях, і стріляти в стан розмонтованого компонента він не має
	 * (§ 7.5).
	 */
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
	<!--
		Вихід зі сторінки (§ 8.4): тестувальник приходить сюди за прямим
		посиланням, тож ні історії, ні пункта меню в нього немає.
		`resolve('/')` замість склеювання з `base`: адреса звіряється з реальним
		переліком маршрутів на етапі компіляції.
	-->
	<!--
		ВИХІД ЗІ СТОРІНКИ ПІД КАНОНІЧНИМ ІМЕНЕМ (§ 8.4, `BETA-SCREEN-LINKS`).

		Посилання було й доти, під власною назвою `beta-back-link`. Канон 9.15
		дав цьому елементу ім'я `beta-home-link`, і два імені на той самий
		елемент у десяти реалізаціях коштують дорожче, ніж одне перейменування:
		перейменування локатора не чіпає `id` пункта й тому нікому не стирає
		прогрес (§ 2.2).
	-->
	<a class="back" href={resolve('/')} data-testid="beta-home-link">← {say(UI_TEXT.backHome)}</a>

	<h1 data-testid="beta-page-title">{say(UI_TEXT.pageTitle)}</h1>
	<p class="intro" data-testid="beta-intro-text">{say(UI_TEXT.intro)}</p>

	<p class="progress">
		{say(UI_TEXT.progress)}:
		<strong data-testid="beta-progress-value">{fresh} / {total}</strong>
		<!--
			Версія була видима й доти — не було ЛОКАТОРА (§ 8.5.1,
			`BETA-VERSION-VISIBLE`). Підказка «позначено на іншій версії: 1.2.7»
			на пункті має сенс лише поряд із числом ПОТОЧНОЇ збірки, а довести,
			що воно нікуди не поділося, без імені неможливо.
		-->
		<span class="version" data-testid="beta-version-text">({version})</span>
	</p>

	<!--
		Лічильник на КОЖНІЙ вкладці (§ 8.1). Загальне число не відповідає на
		питання, яке тестувальник собі ставить: чи закінчена ця вкладка. Вкладок
		п'ять, проходять їх по одній, і без лічильника позицію доводиться тримати
		в голові.
	-->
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

	<!--
		КУДИ ЙТИ ПО ЦЮ ВКЛАДКУ (§ 8.4, `BETA-SCREEN-LINKS`).

		Показаний той САМИЙ перелік, що читає інваріант § 5.1, тож розійтися з
		дійсністю непоміченим він не може — на відміну від окремого списку
		«корисних посилань», який поповнити забувають.
	-->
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

	{#each groups as group, levelIndex (group.level)}
		<section class="level" data-testid="beta-level-{group.level}-section">
			<h2 class="level-title">
				{say(UI_TEXT.levels[group.level])}
				<!-- Скільки пунктів у блоці — видно до того, як у нього заходити (§ 8.7). -->
				<span class="level-count">{group.checks.length}</span>
			</h2>

			<!--
				Нумерація НАСКРІЗНА по вкладці (§ 2.2), а не з одиниці в кожному рівні.
				Рівнів на екрані до трьох, і три пункти «1.» на одній сторінці роблять
				номер марним саме тоді, коли він потрібен: людина каже «зламалося на
				третьому», а не «зламалося на `common_7`». `start` на `<ol>` замість
				окремого лічильника: список і так нумерує себе сам.
			-->
			<ol
				class="checks"
				start={groups.slice(0, levelIndex).reduce((n, g) => n + g.checks.length, 0) + 1}
			>
				{#each group.checks as check (check.id)}
					{@const mark = marks[check.id]}
					<li
						class="check"
						class:vote-fail={mark?.vote === 'fail'}
						class:vote-unclear={mark?.vote === 'unclear'}
						class:vote-ok={mark?.vote === 'ok'}
						class:vote-skip={mark?.vote === 'skip'}
						data-testid="beta-check-{tid(check.id)}-item"
					>
						<p class="category" data-testid="beta-check-{tid(check.id)}-category-text">
							{say(check.category)}
						</p>
						<p class="text" data-testid="beta-check-{tid(check.id)}-text">{say(check.text)}</p>

						{#if check.coverage === 'covered'}
							<p class="covered-by">{say(UI_TEXT.coveredBy)}: <code>{check.test}</code></p>
						{/if}

						<div class="votes">
							{#each ['ok', 'fail', 'unclear', 'skip'] as const as value (value)}
								<button
									type="button"
									class="vote vote-{value}"
									class:picked={mark?.vote === value}
									aria-pressed={mark?.vote === value}
									data-testid="beta-vote-{tid(check.id)}-{value}-btn"
									onclick={() => vote(check.id, value)}
								>
									{say(UI_TEXT.votes[value])}
								</button>
							{/each}
						</div>

						{#if isStale(mark, version)}
							<p class="stale" data-testid="beta-check-{tid(check.id)}-stale-hint">
								{say(UI_TEXT.stale)}: {mark.version}
							</p>
						{/if}
					</li>
				{/each}
			</ol>
		</section>
	{/each}

	<div class="actions">
		<button type="button" class="primary" data-testid="beta-report-btn" onclick={copyReport}>
			{say(UI_TEXT.report)}
		</button>
		<button type="button" class="danger" data-testid="beta-clear-btn" onclick={doClear}>
			{clearArmed ? say(UI_TEXT.clearConfirm) : say(UI_TEXT.clear)}
		</button>
	</div>

	<!--
		ДВІ ПІДКАЗКИ, А НЕ ОДНА (§ 6.2.1, `BETA-REPORT-HINT-SPLIT`).

		Доти `beta-report-hint` показував і «скопійовано», і «буфер недоступний»,
		тож сценарій «підказка видима» зеленів однаково в обох випадках — тобто
		перевірка запасного шляху не перевіряла запасного шляху.
	-->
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
		--vote-fail: light-dark(#dc2626, #ef4444);
		--vote-unclear: light-dark(#b45309, #fbbf24);
		--vote-ok: light-dark(#15803d, #22c55e);
		--vote-skip: light-dark(#0284c7, #38bdf8);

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
	}

	.version {
		color: var(--text-muted);
	}

	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 1.5rem;
	}

	.tab {
		/* 44 px — власний стандарт проєкту для цілей дотику, а не мінімум WCAG. */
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

	/* Рівна ширина цифр: лічильники в ряду вкладок не мусять стрибати. */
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

	.screens-title {
		font-size: 0.85rem;
		color: var(--text-muted);
	}

	.screens-list {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	/*
	 * Посилання на екран виглядає кнопкою й тримає 44 px на дотик (ACCESSIBILITY).
	 * `min-width: 44px` та `min-height: 44px` гарантують тач-таргет навіть для коротких адрес на кшталт `/`.
	 */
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
		transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
	}

	.screen:hover {
		border-color: var(--accent-primary);
		background: color-mix(in srgb, var(--bg-surface), var(--accent-primary) 12%);
		color: var(--accent-text, var(--text-main));
	}

	.screen:active {
		transform: scale(0.98);
	}

	.level-count {
		margin-inline-start: 0.4rem;
		padding: 0.05rem 0.4rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 999px;
		font-size: 0.75rem;
		font-variant-numeric: tabular-nums;
	}

	/* 44px — власний стандарт проєкту для цілей дотику, і для посилання теж. */
	.back {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		margin-bottom: 0.25rem;
		color: var(--text-muted);
		text-decoration: none;
	}

	.back:hover {
		color: var(--text-main);
		text-decoration: underline;
	}

	.level {
		margin-bottom: 2rem;
	}

	.level-title {
		font-size: 1rem;
		color: var(--text-muted);
		text-transform: none;
		margin: 0 0 0.75rem;
	}

	.checks {
		list-style: decimal;
		padding-left: 1.5rem;
		margin: 0;
		display: grid;
		gap: 1rem;
	}

	.check {
		background: var(--bg-card);
		border: 1px solid var(--border-main);
		border-radius: 0.75rem;
		padding: clamp(0.75rem, 2vw, 1.25rem);
		box-shadow: var(--shadow-main);
		transition: border-color 0.15s ease, border-width 0.15s ease;
	}

	.check.vote-fail { border: 2px solid var(--vote-fail); }
	.check.vote-unclear { border: 2px solid var(--vote-unclear); }
	.check.vote-ok { border: 2px solid var(--vote-ok); }
	.check.vote-skip { border: 2px solid var(--vote-skip); }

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

	/*
	 * Стан позначається НЕ лише кольором (ACCESSIBILITY-v9): вибраний варіант
	 * отримує ще й товщу рамку та напівжирний напис. Інакше він недоступний тому,
	 * хто кольори не розрізняє, — а це найчастіша вада зору серед чоловіків.
	 */
	.vote {
		min-height: 44px;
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

	.actions .danger {
		border-color: var(--warning-color);
	}

	.report-hint {
		margin-top: 1rem;
		color: var(--accent-text);
	}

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
