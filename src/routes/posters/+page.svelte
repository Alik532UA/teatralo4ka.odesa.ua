<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { locale, t } from 'svelte-i18n';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { seo } from '#lib/services/seo.svelte';
	import { fullscreen } from '#lib/services/fullscreen.svelte';
	import { session } from '#lib/services/storage';
	import {
		POSTERS_LIST,
		POSTER_GROUPS,
		DEFAULT_POSTER_THEME,
		DEFAULT_DEFENDERS_THEME,
		DEFAULT_GALAXY_AWARD_THEME,
		DEFAULT_UART_BOOKLET_THEME,
		type PosterId
	} from '#lib/data/posters';
	import DanceStudioPoster from '#lib/components/posters/DanceStudioPoster.svelte';
	import DefendersPoetryPoster from '#lib/components/posters/DefendersPoetryPoster.svelte';
	import DigitalAnniversaryPoster from '#lib/components/posters/DigitalAnniversaryPoster.svelte';
	import AnniversaryBookletPoster from '#lib/components/posters/AnniversaryBookletPoster.svelte';
	import Anniversary30Poster from '#lib/components/posters/Anniversary30Poster.svelte';
	import Anniversary30CharityPoster from '#lib/components/posters/Anniversary30CharityPoster.svelte';
	import PosviataInvitationPoster from '#lib/components/posters/PosviataInvitationPoster.svelte';
	import GalaxyAwardPoster from '#lib/components/posters/GalaxyAwardPoster.svelte';
	import UartSecretsBookletPoster from '#lib/components/posters/UartSecretsBookletPoster.svelte';
	import UartDosvidBookletPoster from '#lib/components/posters/UartDosvidBookletPoster.svelte';
	import UartSecretsA1Poster from '#lib/components/posters/UartSecretsA1Poster.svelte';
	import UartVivcekkiA1Poster from '#lib/components/posters/UartVivcekkiA1Poster.svelte';
	import UartVivcekkiNightA1Poster from '#lib/components/posters/UartVivcekkiNightA1Poster.svelte';
	import UartVivcekkiTicketsPoster from '#lib/components/posters/UartVivcekkiTicketsPoster.svelte';
	import NewYearPlanetPoster from '#lib/components/posters/NewYearPlanetPoster.svelte';
	import RepertoireNovemberA1Poster from '#lib/components/posters/RepertoireNovemberA1Poster.svelte';
	import PosterThemePicker from '#lib/components/posters/PosterThemePicker.svelte';
	import PosterExportMenu from '#lib/components/posters/PosterExportMenu.svelte';
	import { waitForImages } from '#lib/utils/posterExport';
	import { ensureFontsReady } from '#lib/utils/fonts';
	import { isTypingTarget } from '#lib/services/keyboard';
	import { Printer, Expand, Shrink, Sparkles, LayoutList, Calendar } from '@lucide/svelte';

	const lang = $derived($locale === 'en' ? 'en' : 'uk');
	const isEn = $derived(lang === 'en');

	let activePoster = $state<PosterId>(POSTERS_LIST[0].id);
	let activeSeasonId = $state<string>(
		POSTER_GROUPS.find((g) => g.ids.includes(POSTERS_LIST[0].id))?.id ?? POSTER_GROUPS[0].id
	);
	const activeGroup = $derived(
		POSTER_GROUPS.find((g) => g.id === activeSeasonId) ?? POSTER_GROUPS[0]
	);
	let selectedTheme = $state<string>(
		POSTERS_LIST[0].id === 'defenders-hearts' ? DEFAULT_DEFENDERS_THEME : DEFAULT_POSTER_THEME
	);
	let printMode = $state<'digital' | 'paper'>('digital');
	let fullscreenButton = $state<HTMLButtonElement | null>(null);
	let isUnlocked = $state(false);
	let hPressCount = 0;
	let hTimer: ReturnType<typeof setTimeout> | null = null;

	onMount(() => {
		void ensureFontsReady();
		updatePrintScale();
		window.addEventListener('resize', updatePrintScale);
		if (session.get('posters_unlocked') === 'true' || page.url.searchParams.get('unlocked') === '1') {
			isUnlocked = true;
		}

		const param = page.url.searchParams.get('poster') as PosterId | null;
		if (param && POSTERS_LIST.some((p) => p.id === param)) {
			activePoster = param;
			const group = POSTER_GROUPS.find((g) => g.ids.includes(param));
			if (group) activeSeasonId = group.id;
		}
		const themeParam = page.url.searchParams.get('theme');
		if (themeParam) selectedTheme = themeParam;
		else if (activePoster === 'defenders-hearts') selectedTheme = DEFAULT_DEFENDERS_THEME;
		else if (activePoster === 'galaxy-award-podiakova') selectedTheme = DEFAULT_GALAXY_AWARD_THEME;
		else if (activePoster === 'anniversary-booklet') selectedTheme = 'yellow-brand';
		else if (activePoster === 'uart-vivcekki-a1' || activePoster === 'uart-vivcekki-tickets') selectedTheme = 'warm-cream';
		else if (activePoster === 'uart-secrets-booklet' || activePoster === 'uart-dosvid-booklet' || activePoster === 'uart-secrets-a1' || activePoster === 'uart-vivcekki-night-a1' || activePoster === 'repertoire-november-a1') selectedTheme = DEFAULT_UART_BOOKLET_THEME;

		const modeParam = page.url.searchParams.get('mode');
		if (modeParam === 'paper' || modeParam === 'digital') {
			printMode = modeParam;
		}

		return () => {
			window.removeEventListener('resize', updatePrintScale);
		};
	});

	/** На телефоні перелік гортається у власному вікні — обрана афіша не мусить лишатися за його краєм. */
	function keepTabVisible(node: HTMLElement) {
		const list = node.parentElement;
		if (!list) return;
		const top = node.offsetTop;
		const bottom = top + node.offsetHeight;
		if (top < list.scrollTop || bottom > list.scrollTop + list.clientHeight) {
			list.scrollTop = top - (list.clientHeight - node.offsetHeight) / 2;
		}
	}

	function selectSeason(groupId: string) {
		activeSeasonId = groupId;
		const group = POSTER_GROUPS.find((g) => g.id === groupId);
		if (group && group.ids.length > 0) {
			if (!group.ids.includes(activePoster)) {
				selectPoster(group.ids[0]);
			}
		}
	}

	function selectPoster(id: PosterId) {
		activePoster = id;
		const foundGroup = POSTER_GROUPS.find((g) => g.ids.includes(id));
		if (foundGroup && foundGroup.id !== activeSeasonId) {
			activeSeasonId = foundGroup.id;
		}
		const nextUrl = new URL(window.location.href);
		nextUrl.searchParams.set('poster', id);
		if (id === 'defenders-hearts' && selectedTheme === DEFAULT_POSTER_THEME) {
			selectedTheme = DEFAULT_DEFENDERS_THEME;
			nextUrl.searchParams.set('theme', DEFAULT_DEFENDERS_THEME);
		} else if (id === 'galaxy-award-podiakova') {
			selectedTheme = DEFAULT_GALAXY_AWARD_THEME;
			nextUrl.searchParams.set('theme', DEFAULT_GALAXY_AWARD_THEME);
		} else if (id === 'anniversary-booklet') {
			selectedTheme = 'yellow-brand';
			nextUrl.searchParams.set('theme', 'yellow-brand');
		} else if (id === 'uart-vivcekki-a1' || id === 'uart-vivcekki-tickets') {
			selectedTheme = 'warm-cream';
			nextUrl.searchParams.set('theme', 'warm-cream');
		} else if (id === 'uart-secrets-booklet' || id === 'uart-dosvid-booklet' || id === 'uart-secrets-a1' || id === 'uart-vivcekki-night-a1' || id === 'repertoire-november-a1') {
			selectedTheme = DEFAULT_UART_BOOKLET_THEME;
			nextUrl.searchParams.set('theme', DEFAULT_UART_BOOKLET_THEME);
		} else if ((id === 'dance-studio' || id === 'anniversary-30') && (selectedTheme.startsWith('defenders-') || selectedTheme.startsWith('galaxy-'))) {
			selectedTheme = DEFAULT_POSTER_THEME;
			nextUrl.searchParams.set('theme', DEFAULT_POSTER_THEME);
		}
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- базовий шлях додано через resolve(), search+hash не приймаються правилом
		goto(resolve('/posters') + nextUrl.search + nextUrl.hash, { state: page.state, shallow: true, replace: true });
	}

	function selectTheme(themeId: string) {
		selectedTheme = themeId;
		const nextUrl = new URL(window.location.href);
		nextUrl.searchParams.set('theme', themeId);
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- базовий шлях додано через resolve(), search+hash не приймаються правилом
		goto(resolve('/posters') + nextUrl.search + nextUrl.hash, { state: page.state, shallow: true, replace: true });
	}

	function selectPrintMode(mode: 'digital' | 'paper') {
		printMode = mode;
		const nextUrl = new URL(window.location.href);
		if (mode === 'paper') {
			nextUrl.searchParams.set('mode', 'paper');
		} else {
			nextUrl.searchParams.delete('mode');
		}
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- базовий шлях додано через resolve(), search+hash не приймаються правилом
		goto(resolve('/posters') + nextUrl.search + nextUrl.hash, { state: page.state, shallow: true, replace: true });
	}

	let printScope = $state<'current' | 'all-book'>('current');

	async function handlePrint(scope: 'current' | 'all-book' = 'current') {
		printScope = scope;
		await ensureFontsReady();
		await tick();
		await waitForImages(posterContentEl);
		updatePrintScale();
		window.print();
	}

	function handleKeydown(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
			event.preventDefault();
			void handlePrint();
			return;
		}

		if (isTypingTarget(event.target)) {
			return;
		}

		const k = event.key.toLowerCase();
		if (k === 'h' || k === 'р') {
			hPressCount += 1;
			if (hTimer) clearTimeout(hTimer);
			if (hPressCount >= 3) {
				isUnlocked = !isUnlocked;
				hPressCount = 0;
				session.set('posters_unlocked', String(isUnlocked));
			} else {
				hTimer = setTimeout(() => {
					hPressCount = 0;
				}, 1500);
			}
		}
	}

	// Повний екран через сервіс fullscreen
	$effect(() => {
		const stopWatching = fullscreen.watch();
		return () => {
			stopWatching();
			if (fullscreen.active) fullscreen.toggle();
			document.body.classList.remove('posters-fullscreen');
		};
	});

	$effect(() => {
		document.body.classList.toggle('posters-fullscreen', fullscreen.active);
	});

	let lastFullscreen = false;
	$effect(() => {
		const active = fullscreen.active;
		const button = fullscreenButton;
		if (active === lastFullscreen) return;
		lastFullscreen = active;
		if (button && (!document.activeElement || document.activeElement === document.body)) {
			button.focus();
		}
	});

	$effect(() => {
		seo.update({
			title: isEn
				? `School Posters - ${$t('seo.brandTitle')}`
				: `Афіші школи - Цифрові плакати та роздруківка - ${$t('seo.brandTitle')}`,
			description: isEn
				? 'Official digital posters and playbills of Odesa Theatre School: dance collective enrollment, Defenders Day poetry playbill, interactive view, and A4 print.'
				: 'Офіційні цифрові афіші Одеської театральної школи: набір у танцювальний колектив, поетична композиція до Дня захисників, цифровий перегляд та роздруківка у форматі A4.'
		});
	});

	const activeMeta = $derived(
		POSTERS_LIST.find((p) => p.id === activePoster) ?? POSTERS_LIST[0]
	);
	const isLandscape = $derived(activeMeta.format === 'a4-landscape');
	const isA1 = $derived(activeMeta.format === 'a1-portrait');

	let posterContentEl = $state<HTMLElement | null>(null);
	let printScale = $state(1);
	let canvasWidthComputed = $state(985);
	let canvasHeightComputed = $state(1393);

	const canvasWidth = $derived(
		activeMeta.canvasWidth ?? (isLandscape ? 1120 : isA1 ? 1200 : 960)
	);

	const sheetWidthMm = $derived(isLandscape ? 297 : isA1 ? 594 : 210);
	const sheetHeightMm = $derived(isLandscape ? 210 : isA1 ? 841 : 297);

	function updatePrintScale() {
		if (typeof document !== 'undefined') {
			let styleEl = document.getElementById('poster-print-page') as HTMLStyleElement | null;
			if (!styleEl) {
				styleEl = document.createElement('style');
				styleEl.id = 'poster-print-page';
				document.head.appendChild(styleEl);
			}
			const sizeRule = isA1 ? 'auto' : isLandscape ? 'A4 landscape' : 'A4 portrait';
			styleEl.textContent = `@page { size: ${sizeRule}; margin: 0; }`;
		}

		if (!posterContentEl || typeof window === 'undefined') return;

		if (activeMeta.isMultiSheet) {
			printScale = 1;
			return;
		}

		const mmToPx = 96 / 25.4;
		const sheetWidthPx = sheetWidthMm * mmToPx;

		const targetEl = (posterContentEl.firstElementChild as HTMLElement) || posterContentEl;

		const prevWidth = targetEl.style.width;
		const prevMaxWidth = targetEl.style.maxWidth;
		targetEl.style.width = `${canvasWidth}px`;
		targetEl.style.maxWidth = `${canvasWidth}px`;
		const naturalHeight = targetEl.scrollHeight || targetEl.offsetHeight || 1;
		targetEl.style.width = prevWidth;
		targetEl.style.maxWidth = prevMaxWidth;

		// Exact aspect ratio of paper sheet
		const sheetRatio = sheetWidthMm / sheetHeightMm;
		const targetCanvasHeight = naturalHeight;
		const targetCanvasWidth = targetCanvasHeight * sheetRatio;

		canvasWidthComputed = Math.round(targetCanvasWidth);
		canvasHeightComputed = Math.round(targetCanvasHeight);

		printScale = Math.round((sheetWidthPx / canvasWidthComputed) * 10000) / 10000;
	}

	$effect(() => {
		void activePoster;
		void selectedTheme;
		void printMode;
		if (typeof window !== 'undefined') {
			requestAnimationFrame(() => {
				updatePrintScale();
			});
		}
	});
</script>

<svelte:head>
	<link rel="preload" href="/fonts/e-Ukraine-Medium.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
	{#if isA1}
		<style>@page { size: auto; margin: 0; }</style>
	{:else if isLandscape}
		<style>@page { size: A4 landscape; margin: 0; }</style>
	{:else}
		<style>@page { size: A4 portrait; margin: 0; }</style>
	{/if}
	{#if !activeMeta.isMultiSheet}
		<style>
			@media print {
				html, body {
					height: 100% !important;
					max-height: 100% !important;
					overflow: hidden !important;
				}
			}
		</style>
	{:else}
		<style>
			@media print {
				html, body {
					height: auto !important;
					max-height: none !important;
					overflow: visible !important;
				}
			}
		</style>
	{/if}
</svelte:head>
<svelte:window
	onkeydown={handleKeydown}
	onbeforeprint={() => {
		void ensureFontsReady();
		updatePrintScale();
	}}
	onafterprint={() => {
		printScope = 'current';
	}}
/>

<div class="posters-page" data-testid="posters-page-section">
	<div class="container posters-container">
		<!-- Панель управління та перемикач афіш -->
		<header class="posters-header">
			<div class="header-intro">
				<div class="header-badge">
					<Sparkles size={14} aria-hidden="true" />
					<span>{isEn ? 'Digital Playbills & Posters' : 'Цифрові афіші та плакати'}</span>
				</div>
				<h1 class="header-title" data-testid="posters-page-title">
					{isEn ? 'School Posters' : 'Афіші школи'}
				</h1>
				<p class="header-lead">
					{isEn
						? 'Interactive vector posters with high-quality A4 printing support.'
						: 'Цифрові фірмові афіші Одеської театральної школи з підтримкою якісного друку формату A4.'}
				</p>
			</div>

			<!-- Панель дій та вкладок -->
			<div class="posters-toolbar" data-testid="posters-toolbar">
				{#if isUnlocked}
					<!-- Дворівнева панель перемикання: 1) Сезони/Категорії, 2) Афіші активного сезону -->
					<div class="poster-nav-wrapper">
						<!-- Рівень 1: Вибір сезону / року -->
						<div class="season-row" role="tablist" aria-label={isEn ? 'Choose season' : 'Оберіть навчальний рік або категорію'}>
							<span class="nav-section-title">{isEn ? 'Season:' : 'Сезон:'}</span>
							<div class="season-tabs">
								{#each POSTER_GROUPS as group (group.id)}
									<button
										type="button"
										role="tab"
										aria-selected={activeSeasonId === group.id}
										class="season-tab-btn"
										class:season-tab-btn--active={activeSeasonId === group.id}
										onclick={() => selectSeason(group.id)}
										data-testid={`season-tab-${group.id}-btn`}
									>
										<Calendar size={13} aria-hidden="true" />
										<span class="season-label">{isEn ? group.titleEn : group.titleUk}</span>
										<span class="season-count">{group.ids.length}</span>
									</button>
								{/each}
							</div>
						</div>

						<!-- Рівень 2: Афіші обраного сезону -->
						{#if activeGroup}
							<div class="poster-subtabs" role="tablist" aria-label={isEn ? 'Posters in active season' : 'Афіші обраного сезону'}>
								{#each activeGroup.ids as pid (pid)}
									{@const item = POSTERS_LIST.find((p) => p.id === pid)}
									{#if item}
										<button
											type="button"
											role="tab"
											aria-selected={activePoster === item.id}
											class="tab-btn"
											class:tab-btn--active={activePoster === item.id}
											onclick={() => selectPoster(item.id)}
											data-testid={`poster-tab-${item.id}-btn`}
											{@attach (node) => {
												if (activePoster === item.id) keepTabVisible(node);
											}}
										>
											<span class="tab-label">{isEn ? item.titleEn : item.titleUk}</span>
											{#if item.dateBadgeUk}
												<span class="tab-badge">{isEn ? item.dateBadgeEn : item.dateBadgeUk}</span>
											{/if}
										</button>
									{/if}
								{/each}
							</div>
						{/if}
					</div>
				{:else}
					{@const currentItem = POSTERS_LIST.find((p) => p.id === activePoster)}
					<div class="poster-single-meta">
						<LayoutList size={15} aria-hidden="true" />
						<span class="single-meta-title">{isEn ? currentItem?.titleEn : currentItem?.titleUk}</span>
						{#if currentItem?.dateBadgeUk}
							<span class="tab-badge">{isEn ? currentItem.dateBadgeEn : currentItem.dateBadgeUk}</span>
						{/if}
					</div>
				{/if}

				<!-- Дії: Вибір фону, Друк та Повний екран -->
				<div class="poster-actions">
					{#if activePoster === 'anniversary-30' || activePoster === 'anniversary-30-charity'}
						<div class="print-mode-toggle" role="group" aria-label={isEn ? 'Poster format' : 'Формат афіші'}>
							<button
								type="button"
								class="mode-toggle-btn"
								class:mode-toggle-btn--active={printMode === 'digital'}
								onclick={() => selectPrintMode('digital')}
								title={isEn ? 'Interactive digital version with clickable buttons and links' : 'Інтерактивна цифрова версія з кнопками копіювання та посиланнями'}
								data-testid="print-mode-digital-btn"
							>
								<Sparkles size={13} aria-hidden="true" />
								<span>{isEn ? 'Digital' : 'Електронна'}</span>
							</button>
							<button
								type="button"
								class="mode-toggle-btn"
								class:mode-toggle-btn--active={printMode === 'paper'}
								onclick={() => selectPrintMode('paper')}
								title={isEn ? 'Clean paper print version without screen buttons' : 'Версія для друку на папері без екранних кнопок'}
								data-testid="print-mode-paper-btn"
							>
								<Printer size={13} aria-hidden="true" />
								<span>{isEn ? 'For print' : 'Для друку'}</span>
							</button>
						</div>
					{/if}

					{#if activePoster === 'anniversary-booklet' || activePoster === 'dance-studio' || activePoster === 'defenders-hearts' || activePoster === 'galaxy-award-podiakova' || activePoster === 'uart-secrets-booklet' || activePoster === 'uart-dosvid-booklet' || activePoster === 'uart-secrets-a1' || activePoster === 'uart-vivcekki-a1' || activePoster === 'uart-vivcekki-night-a1' || activePoster === 'uart-vivcekki-tickets' || activePoster === 'repertoire-november-a1' || activePoster === 'anniversary-30' || activePoster === 'anniversary-30-charity'}
						<PosterThemePicker
							{selectedTheme}
							posterId={activePoster}
							{isEn}
							onSelect={selectTheme}
						/>
					{/if}

					<PosterExportMenu
						posterContainer={posterContentEl}
						posterId={activePoster}
						themeId={selectedTheme}
						{isEn}
						{isA1}
						isMultiSheet={activeMeta.isMultiSheet}
						onPrint={handlePrint}
					/>

					<button
						type="button"
						bind:this={fullscreenButton}
						class="action-btn action-btn--fullscreen"
						onclick={() => fullscreen.toggle()}
						title={fullscreen.active
							? (isEn ? 'Exit fullscreen' : 'Вийти з повного екрана')
							: (isEn ? 'Fullscreen mode' : 'На весь екран')}
						data-testid="posters-fullscreen-btn"
					>
						{#if fullscreen.active}
							<Shrink size={16} aria-hidden="true" />
							<span>{isEn ? 'Exit' : 'Згорнути'}</span>
						{:else}
							<Expand size={16} aria-hidden="true" />
							<span>{isEn ? 'Fullscreen' : 'На весь екран'}</span>
						{/if}
					</button>
				</div>
			</div>
		</header>

		<!-- Основний слот плаката -->
		<section
			class="poster-viewport"
			class:poster-viewport--multi-sheet={activeMeta.isMultiSheet}
			style="--print-scale: {printScale}; --print-canvas-width: {canvasWidthComputed}px; --print-canvas-height: {canvasHeightComputed}px; --sheet-width: {sheetWidthMm}mm; --sheet-height: {sheetHeightMm}mm;"
			data-testid="poster-active-container"
		>
			<div class="poster-scaler" bind:this={posterContentEl}>
				{#if activePoster === 'anniversary-booklet'}
					<AnniversaryBookletPoster {isEn} themeId={selectedTheme} {printScope} />
				{:else if activePoster === 'anniversary-30'}
					<Anniversary30Poster {isEn} themeId={selectedTheme} {printMode} />
				{:else if activePoster === 'anniversary-30-charity'}
					<Anniversary30CharityPoster {isEn} themeId={selectedTheme} {printMode} />
				{:else if activePoster === 'repertoire-november-a1'}
					<RepertoireNovemberA1Poster {isEn} themeId={selectedTheme} onSelectTheme={selectTheme} />
				{:else if activePoster === 'uart-secrets-booklet'}
					<UartSecretsBookletPoster {isEn} themeId={selectedTheme} />
				{:else if activePoster === 'uart-dosvid-booklet'}
					<UartDosvidBookletPoster {isEn} themeId={selectedTheme} />
				{:else if activePoster === 'uart-secrets-a1'}
					<UartSecretsA1Poster {isEn} themeId={selectedTheme} />
				{:else if activePoster === 'uart-vivcekki-a1'}
					<UartVivcekkiA1Poster {isEn} themeId={selectedTheme} />
				{:else if activePoster === 'uart-vivcekki-night-a1'}
					<UartVivcekkiNightA1Poster {isEn} themeId={selectedTheme} />
				{:else if activePoster === 'uart-vivcekki-tickets'}
					<UartVivcekkiTicketsPoster {isEn} themeId={selectedTheme} />
				{:else if activePoster === 'newyear-planet-invitation'}
					<NewYearPlanetPoster {isEn} />
				{:else if activePoster === 'defenders-hearts'}
					<DefendersPoetryPoster {isEn} themeId={selectedTheme} />
				{:else if activePoster === 'galaxy-award-podiakova'}
					<GalaxyAwardPoster {isEn} themeId={selectedTheme} />
				{:else if activePoster === 'posviata-invitation'}
					<PosviataInvitationPoster {isEn} />
				{:else if activePoster === 'anniversary-28'}
					<DigitalAnniversaryPoster {isEn} />
				{:else}
					<DanceStudioPoster {isEn} themeId={selectedTheme} />
				{/if}
			</div>
		</section>
	</div>
</div>

<style>
	.posters-page {
		padding: var(--page-pad-top) 0 var(--page-pad-bottom);
		min-height: 85dvh;
	}

	.posters-container {
		display: flex;
		flex-direction: column;
		gap: clamp(16px, 3cqi, 32px);
		max-width: 1200px;
		margin: 0 auto;
		padding: 0 16px;
	}

	.posters-header {
		position: relative;
		z-index: 20;
		display: flex;
		flex-direction: column;
		gap: clamp(16px, 2.5cqi, 24px);
	}

	.header-intro {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 8px;
	}

	.header-badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: var(--bg-surface);
		color: var(--accent-text, #b45309);
		font-size: 0.82rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		padding: 4px 12px;
		border-radius: 999px;
		border: 1px solid var(--color-border);
	}

	.header-title {
		margin: 0;
		font-size: clamp(1.8rem, 4.5vw, 2.8rem);
		font-weight: 900;
		color: var(--text-title);
		letter-spacing: -0.02em;
	}

	.header-lead {
		margin: 0;
		max-width: 620px;
		font-size: clamp(0.95rem, 1.8vw, 1.15rem);
		color: var(--text-muted);
		line-height: 1.45;
	}

	/* Панель інструментів */
	.posters-toolbar {
		position: relative;
		z-index: 20;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		background: var(--bg-card);
		backdrop-filter: blur(12px);
		border: 1px solid var(--color-border);
		border-radius: 18px;
		padding: 8px 12px;
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.04);
	}

	.poster-single-meta { display: inline-flex; align-items: center; gap: 8px; font-size: 0.88rem; font-weight: 700; color: var(--text-title); padding: 4px 8px; }
	.single-meta-title { white-space: nowrap; }

	.poster-nav-wrapper {
		display: flex;
		flex-direction: column;
		gap: 8px;
		/* Перелік завжди на всю ширину: інакше кнопки дій ставали поруч і стискали
		   його в один стовпчик, а вибір афіші перекидав усю панель. */
		flex: 1 1 100%;
		min-width: 0;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--color-border);
	}

	.season-row {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.nav-section-title {
		font-size: 0.74rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-muted);
		padding: 2px 0;
	}

	.season-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
	}

	.season-tab-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border-radius: 9px;
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-muted);
		background: var(--bg-surface);
		border: 1px solid var(--color-border);
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.season-tab-btn:hover {
		color: var(--text-title);
		background: color-mix(in srgb, var(--bg-surface), var(--text-main) 8%);
		border-color: var(--color-border);
	}

	.season-tab-btn--active {
		color: var(--text-title);
		background: var(--bg-card);
		border-color: var(--accent-text, #00b5ec);
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
	}

	.season-label {
		white-space: nowrap;
	}

	.season-count {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 17px;
		height: 17px;
		padding: 0 4px;
		border-radius: 9px;
		font-size: 0.7rem;
		font-weight: 800;
		background: rgba(0, 0, 0, 0.08);
		color: var(--text-muted);
	}

	.season-tab-btn--active .season-count {
		background: #111827;
		color: #ffffff;
	}

	:global(.theme-dark) .season-count,
	:global(.theme-dim) .season-count {
		background: rgba(255, 255, 255, 0.12);
		color: var(--text-main);
	}

	:global(.theme-dark) .season-tab-btn--active .season-count,
	:global(.theme-dim) .season-tab-btn--active .season-count {
		background: #ffed00;
		color: #111827;
	}

	.poster-subtabs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr));
		gap: 6px;
	}

	.tab-btn { display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: 2px; min-width: 0; min-height: 52px; padding: 7px 12px; border-radius: 12px; font-size: 0.86rem; font-weight: 600; line-height: 1.25; text-align: left; color: var(--text-main); background: var(--bg-surface); border: 1px solid var(--color-border); cursor: pointer; transition: background 0.18s ease; }
	.tab-btn:hover { background: color-mix(in srgb, var(--bg-surface), var(--text-main) 8%); }
	.tab-btn--active { background: #ffed00 !important; color: #111827 !important; border-color: rgba(0, 0, 0, 0.12) !important; font-weight: 700; box-shadow: 0 2px 8px rgba(255, 237, 0, 0.4); }
	.tab-badge { font-size: 0.72rem; padding: 2px 6px; border-radius: 6px; background: rgba(0, 0, 0, 0.08); color: inherit; font-weight: 700; }
	.tab-btn .tab-badge { padding: 0; background: none; font-weight: 500; opacity: 0.75; }

	@media (max-width: 600px) {
		.poster-subtabs { position: relative; grid-template-columns: repeat(2, minmax(0, 1fr)); max-height: 42dvh; overflow-y: auto; }
		.poster-actions { width: 100%; }
		.poster-actions :global(button) { white-space: nowrap; }
		.action-btn { padding: 8px 10px; font-size: 0.82rem; }
		/* Лишається значок: назву кнопки читач екрана бере з `title`. */
		.action-btn--fullscreen span { display: none; }
		.tab-btn { font-size: 0.8rem; padding: 7px 9px; overflow-wrap: anywhere; }
	}

	/* Притиснуто праворуч: «Зберегти» й «На весь екран» не зсуваються, коли зʼявляються інші. */
	.poster-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-left: auto; }
	.print-mode-toggle {
		display: inline-flex;
		align-items: center;
		background: var(--bg-surface);
		border: 1px solid var(--color-border);
		border-radius: 12px;
		padding: 3px;
		gap: 3px;
	}
	.mode-toggle-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 5px 10px;
		border-radius: 9px;
		border: none;
		background: transparent;
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-muted);
		cursor: pointer;
		transition: all 0.15s ease;
	}
	.mode-toggle-btn:hover { color: var(--text-title); }
	.mode-toggle-btn--active {
		background: var(--bg-card);
		color: var(--text-title);
		font-weight: 700;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
	}
	.action-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 12px; font-size: 0.88rem; font-weight: 600; cursor: pointer; border: 1px solid var(--color-border); background: var(--bg-card); color: var(--text-main); transition: all 0.18s ease; }
	.action-btn:hover { border-color: var(--accent-primary, #00b5ec); color: var(--accent-text, #0077c8); transform: translateY(-1px); }

	/* Слот відображення */
	.poster-viewport {
		position: relative;
		z-index: 1;
		display: flex;
		justify-content: center;
		width: 100%;
		padding: clamp(8px, 2cqi, 20px) 0;
	}

	.poster-scaler {
		width: 100%;
		display: flex;
		justify-content: center;
	}

	/* Повноекранний режим */
	:global(body.posters-fullscreen) .posters-header { display: none !important; }
	:global(body.posters-fullscreen) .posters-page { padding: 0 !important; min-height: 100dvh !important; background: #111827 !important; }
	:global(body.posters-fullscreen) .poster-viewport { height: 100dvh !important; padding: 0 !important; align-items: center !important; }

	@page {
		size: A4 portrait;
		margin: 0;
	}

	@media print {
		:global(#main-header), :global(.header-blur-layer), :global(#main-footer),
		:global(.footer-spacer), :global(.skip-link), :global(.page-scrollbar),
		:global(.minimap), :global(.dynamic-bg), :global(.bg-container),
		:global(.app__base-bg), :global(.service-layer), :global(.service-badge),
		:global(.badge), :global([data-testid="app-version-value"]),
		:global(.hot-news-bar), :global(#ambient-canvas),
		:global(.theme-transition-overlay), :global(.scroll-to-top),
		:global(.endless-runway), :global(#app-splash), :global(#app-splash-curtains),
		.posters-header { display: none !important; }

		:global(body),
		:global(html),
		:global(.app),
		:global(main#main-content),
		.posters-page,
		.posters-container {
			background: #ffffff !important;
			color: #000000 !important;
			margin: 0 !important;
			padding: 0 !important;
			width: 100% !important;
			max-width: none !important;
			box-shadow: none !important;
			-webkit-print-color-adjust: exact !important;
			print-color-adjust: exact !important;
		}

		/* `main` у +layout.svelte анімує padding-top, а перехід сильніший за
		   `!important`: у першу мить друку відступ під шапку (72 px) ще стоїть
		   і зсуває аркуш униз, обрізаючи колонтитул. */
		:global(main#main-content) {
			transition: none !important;
		}

		/* Односторінковий друкований аркуш */
		.poster-viewport:not(.poster-viewport--multi-sheet),
		.poster-viewport:not(.poster-viewport--multi-sheet) .poster-scaler {
			width: 100% !important;
			height: 100% !important;
			max-width: none !important;
			max-height: none !important;
			display: flex !important;
			align-items: center !important;
			justify-content: center !important;
			overflow: hidden !important;
			margin: 0 !important;
			padding: 0 !important;
			background: transparent !important;
			page-break-inside: avoid !important;
			break-inside: avoid !important;
			page-break-after: avoid !important;
			break-after: avoid !important;
			box-sizing: border-box !important;
			transform: none !important;
		}

		/* Багатосторінкові постери (буклети, запрошення) */
		.poster-viewport--multi-sheet {
			width: 100% !important;
			max-width: none !important;
			height: auto !important;
			max-height: none !important;
			overflow: visible !important;
			display: block !important;
			padding: 0 !important;
			margin: 0 !important;
		}

		.poster-viewport--multi-sheet .poster-scaler {
			width: 100% !important;
			max-width: none !important;
			display: block !important;
			transform: none !important;
		}
	}
</style>
