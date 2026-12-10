<script lang="ts">
	import { staticAsset } from '#lib/utils/asset';
	import {
		UART_VIVCEKKI_A1,
		UART_VIVCEKKI_A1_CLEAN_SHOWTIMES,
		VIVCEKKI_ACCENTS,
		type VivcekkiAccent
	} from '#lib/data/uartVivcekkiA1';
	import { Check, Printer, Camera, Clock, Calendar } from '@lucide/svelte';

	interface Props {
		isEn?: boolean;
		themeId?: string;
	}

	let { isEn = false, themeId = 'warm-cream' }: Props = $props();

	let activeAccent = $state<VivcekkiAccent['id']>('burgundy');
	const accentObj = $derived(VIVCEKKI_ACCENTS.find((a) => a.id === activeAccent) ?? VIVCEKKI_ACCENTS[0]);

	type PosterVersion = 'full' | 'clean';
	let activeVersion = $state<PosterVersion>('clean');

	type SchoolLogoVariant = 'crest' | 'logo2026';
	let schoolLogoVariant = $state<SchoolLogoVariant>('crest');

	function toggleSchoolLogo() {
		schoolLogoVariant = schoolLogoVariant === 'crest' ? 'logo2026' : 'crest';
	}

	const isLight = $derived(themeId === 'uart-light');
	const isDarkFrame = $derived(themeId === 'uart-dark' || themeId === 'uart-black');
	const data = UART_VIVCEKKI_A1;
	const activeShowtimes = $derived(
		activeVersion === 'clean' ? UART_VIVCEKKI_A1_CLEAN_SHOWTIMES : data.showtimes
	);
</script>

<div class="a1-poster-container" data-testid="uart-vivcekki-a1-container">
	<!-- Панель перемикання акценту та логотипа афіші A1 -->
	<div class="a1-toolbar" data-testid="uart-vivcekki-a1-toolbar">
		<div class="toolbar-cluster">
			<span class="toolbar-cluster-label">{isEn ? 'Accent:' : 'Акцент:'}</span>
			<div class="swatch-group" role="tablist" aria-label={isEn ? 'Accent color' : 'Колір акценту'}>
				{#each VIVCEKKI_ACCENTS as acc (acc.id)}
					<button
						type="button"
						role="tab"
						aria-selected={activeAccent === acc.id}
						class="swatch-btn"
						class:swatch-btn--active={activeAccent === acc.id}
						style="background-color: {acc.hex};"
						onclick={() => (activeAccent = acc.id)}
						title={isEn ? acc.en : acc.uk}
						aria-label={isEn ? acc.en : acc.uk}
						data-testid="vivcekki-a1-{acc.id}-btn"
					>
						{#if activeAccent === acc.id}
							<Check size={14} color="#ffffff" strokeWidth={3} aria-hidden="true" />
						{/if}
					</button>
				{/each}
			</div>
		</div>

		<div class="toolbar-side">
			<div class="logo-toggle-wrap">
				<span class="logo-toggle-label">{isEn ? 'Version:' : 'Версія:'}</span>
				<div class="logo-btn-group">
					<button
						type="button"
						class="logo-opt-btn"
						class:logo-opt-btn--active={activeVersion === 'full'}
						onclick={() => (activeVersion = 'full')}
						data-testid="vivcekki-a1-version-full-btn"
					>
						{isEn ? 'Full' : 'Повна'}
					</button>
					<button
						type="button"
						class="logo-opt-btn"
						class:logo-opt-btn--active={activeVersion === 'clean'}
						onclick={() => (activeVersion = 'clean')}
						data-testid="vivcekki-a1-version-clean-btn"
					>
						{isEn ? 'Clean' : 'Чиста'}
					</button>
				</div>
			</div>

			<div class="logo-toggle-wrap">
				<span class="logo-toggle-label">{isEn ? 'Logo:' : 'Лого:'}</span>
				<div class="logo-btn-group">
					<button
						type="button"
						class="logo-opt-btn"
						class:logo-opt-btn--active={schoolLogoVariant === 'crest'}
						onclick={() => (schoolLogoVariant = 'crest')}
						data-testid="vivcekki-a1-logo-crest-btn"
					>
						{isEn ? 'Crest' : 'Герб'}
					</button>
					<button
						type="button"
						class="logo-opt-btn"
						class:logo-opt-btn--active={schoolLogoVariant === 'logo2026'}
						onclick={() => (schoolLogoVariant = 'logo2026')}
						data-testid="vivcekki-a1-logo-2026-btn"
					>
						2026
					</button>
				</div>
			</div>

			<div class="a1-badge-hint">
				<Printer size={13} aria-hidden="true" />
				<span>{isEn ? 'A1 (594 × 841 mm) · 1 page' : 'A1 (594 × 841 мм) · 1 сторона'}</span>
			</div>
		</div>
	</div>

	<!-- Робоче поле постера формату A1 (вертикальне) -->
	<div class="a1-poster-frame" class:a1-poster-frame--dark={isDarkFrame}>
		<article
			class="a1-sheet"
			class:a1-sheet--light={isLight}
			class:a1-sheet--clean={activeVersion === 'clean'}
			style="--accent-main: {accentObj.hex}; --accent-soft: {accentObj.soft}; --accent-border: {accentObj.border};"
			data-testid="uart-vivcekki-a1-card"
			aria-label={isEn ? 'A1 Poster: Vivcekki & Kozuletti' : 'Афіша A1: Вівцеккі та Козулетті'}
		>
			<!-- Фонова ілюстрація на весь аркуш -->
			<img
				src={staticAsset(data.bgImage)}
				alt=""
				class="bg-art"
				width="1365"
				height="2048"
				loading="eager"
				decoding="async"
			/>
			<div class="sky-scrim" aria-hidden="true"></div>

			<div class="sheet-canvas">
				<!-- 1. ВЕРХНЯ ШАПКА: Департамент + 3 логотипи + запрошення -->
				<header class="top-header">
					<p class="dept-line">{isEn ? data.deptEn : data.deptUk}</p>

					<div class="partner-logos">
						<button
							type="button"
							class="logo-switch-btn"
							onclick={toggleSchoolLogo}
							data-testid="vivcekki-a1-logo-toggle-btn"
							title={isEn ? 'Switch school logo' : 'Змінити логотип школи'}
						>
							<img
								src={staticAsset(
									schoolLogoVariant === 'logo2026'
										? '/logo/svg/t4_logo_2026.svg'
										: '/brand/big-emblem/svg/big-emblem-2025-color-color-hands-text.svg'
								)}
								alt={isEn ? 'Odesa Theatre School' : 'Одеська театральна школа'}
								class="p-logo"
								width="1905"
								height="1105"
								loading="eager"
								decoding="async"
							/>
						</button>

						<img
							src={staticAsset('/brand/theatre-projects/pro-teatr-logo-transparent-light.webp')}
							alt={isEn ? 'NGO PRO.THEATRE' : 'ГО «PRO.ТЕАТР»'}
							class="p-logo p-logo--pro"
							width="800"
							height="89"
							loading="eager"
							decoding="async"
						/>

						<img
							src={staticAsset('/brand/theatre-projects/uart-logo-transparent-light.webp')}
							alt={isEn ? 'Educational Theatre UArt' : 'Навчальний театр «UArt»'}
							class="p-logo"
							width="600"
							height="493"
							loading="eager"
							decoding="async"
						/>
					</div>

					{#if activeVersion === 'full'}
						<p class="invite-line">
							{#each isEn ? data.inviteLinesEn : data.inviteLinesUk as line, i (i)}
								<span class="line-block">{line}</span>
							{/each}
						</p>
					{/if}
				</header>

				<!-- 2. НАЗВА ВИСТАВИ -->
				<section class="title-block">
					<h1 class="main-title">«{isEn ? data.titleEn : data.titleUk}»</h1>
					<div class="subtitle-row">
						<span class="pill-badge">
							<span>{isEn ? data.subtitleEn : data.subtitleUk}</span>
						</span>
						{#if activeVersion === 'full'}
							<span class="pill-badge pill-badge--outline">
								<Clock size={14} class="pill-icon" aria-hidden="true" />
								<span>{isEn ? data.durationEn : data.durationUk}</span>
							</span>
						{/if}
					</div>
				</section>

				{#if activeVersion === 'full'}
					<!-- 3. ОПИС (логічні переноси рядків) -->
					<section class="story-card">
						<p class="story-lead">
							{#each isEn ? data.leadLinesEn : data.leadLinesUk as line, i (i)}
								<span class="line-block">{line}</span>
							{/each}
						</p>
					</section>

					<!-- Окремий візуальний контейнер для емоційного акценту -->
					<div class="highlights-card">
						<p class="story-highlights">
							{#each isEn ? data.highlightsLinesEn : data.highlightsLinesUk as line, i (i)}
								<span class="line-block">{line}</span>
							{/each}
						</p>
					</div>
				{/if}

				<!-- Вільний простір для Санти в небі та верхньої частини сцени -->
				<div class="art-spacer" aria-hidden="true"></div>

				{#if activeVersion === 'full'}
					<!-- Окремий візуальний контейнер для вірша (ліворуч знизу, над бонусом) -->
					<blockquote class="verse-card">
						{#each isEn ? data.verseEn : data.verseUk as line, i (i)}
							<span>{line}</span>
						{/each}
					</blockquote>

					<!-- Окремий графічний блок бонусу (ліворуч від балкона, над розкладом) -->
					<div class="bonus-card">
						<div class="bonus-icon-badge" aria-hidden="true">
							<Camera size={24} class="bonus-icon" />
						</div>
						<div class="bonus-body">
							<span class="bonus-eyebrow">{isEn ? 'SPECIAL BONUS' : 'ПРИЄМНИЙ БОНУС'}</span>
							<span class="bonus-text">{isEn ? data.bonusEn : data.bonusUk}</span>
						</div>
					</div>
				{/if}

				<!-- 4. НИЖНІЙ РЯД: Розклад показів + QR на Concert.ua в один ряд -->
				<footer class="bottom-row">
					<div class="schedule-card">
						{#if activeVersion === 'full'}
							<div class="schedule-head">
								<Calendar size={16} class="sched-icon" aria-hidden="true" />
								<span>{isEn ? 'SHOWTIMES' : 'РОЗКЛАД ПОКАЗІВ'}</span>
							</div>
						{/if}
						<div class="schedule-grid">
							{#each activeShowtimes as show (show.dateUk)}
								<div class="show-day-box">
									<span class="show-date">{isEn ? show.dateEn : show.dateUk}</span>
									<div class="show-times">
										{#each show.times as time (time)}
											<span class="show-time-pill">{time}</span>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					</div>

					<div class="qr-card">
						<img
							src={staticAsset(data.qrImage)}
							alt={isEn ? 'Tickets on Concert.ua' : 'Квитки на Concert.ua'}
							class="qr-code-img"
							width="1000"
							height="1000"
							loading="eager"
							decoding="async"
						/>
						<div class="qr-meta">
							<span class="qr-caption">{isEn ? data.ticketsLabelEn : data.ticketsLabelUk}</span>
							<span class="qr-url">concert.ua/uk/events/<br />vivtsekki-ta-kozuletti-odesa</span>
						</div>
					</div>
				</footer>
			</div>
		</article>
	</div>
</div>

<style>
	.a1-poster-container {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
		width: 100%;
	}

	.a1-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		width: 100%;
		max-width: 840px;
		background: var(--bg-card);
		border: 1px solid var(--color-border);
		border-radius: 14px;
		padding: 8px 14px;
		box-sizing: border-box;
	}

	.toolbar-cluster {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.toolbar-cluster-label {
		font-size: 0.78rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-muted);
	}

	.swatch-group {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.swatch-btn {
		width: 26px;
		height: 26px;
		border-radius: 50%;
		border: 2px solid var(--color-border);
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		transition: transform 0.12s ease, border-color 0.15s ease, box-shadow 0.15s ease;
		box-sizing: border-box;
	}

	.swatch-btn:hover {
		transform: scale(1.12);
		border-color: var(--text-title);
	}

	.swatch-btn--active {
		border-color: var(--accent-text, #00b5ec);
		box-shadow: 0 0 0 2px var(--bg-card), 0 0 0 4px var(--accent-text, #00b5ec);
		transform: scale(1.08);
	}

	.toolbar-side {
		display: inline-flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.logo-toggle-wrap {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.logo-toggle-label {
		font-size: 0.76rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--text-muted);
	}

	.logo-btn-group {
		display: inline-flex;
		background: var(--bg-surface);
		border: 1px solid var(--color-border);
		border-radius: 999px;
		padding: 2px;
	}

	.logo-opt-btn {
		border: none;
		background: transparent;
		color: var(--text-muted);
		font-size: 0.74rem;
		font-weight: 700;
		padding: 3px 10px;
		border-radius: 999px;
		cursor: pointer;
		transition: background-color 0.15s ease, color 0.15s ease;
	}

	.logo-opt-btn--active {
		background: var(--bg-card);
		color: var(--text-title);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
	}

	.a1-badge-hint {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.76rem;
		font-weight: 700;
		color: var(--text-muted);
	}

	.a1-poster-frame {
		width: 100%;
		max-width: 840px;
		border-radius: 14px;
		overflow: hidden;
		box-shadow: 0 18px 50px rgba(0, 0, 0, 0.22);
		border: 1px solid var(--color-border);
	}

	.a1-poster-frame--dark {
		box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55);
	}

	/* === ПОСТЕР A1 === */
	.a1-sheet {
		--accent-main: #8b1e24;
		--accent-soft: rgba(139, 30, 36, 0.12);
		--accent-border: rgba(139, 30, 36, 0.35);
		--ink-dark: #221712;
		--ink-muted: #4a372c;

		box-sizing: border-box;
		position: relative;
		width: 100%;
		aspect-ratio: 594 / 841;
		background: #f9efe2;
		color: var(--ink-dark);
		font-family: 'e-Ukraine', var(--font-body), sans-serif;
		container-type: inline-size;
		overflow: hidden;
		-webkit-print-color-adjust: exact !important;
		print-color-adjust: exact !important;
	}

	.bg-art {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center;
		z-index: 0;
		pointer-events: none;
	}

	.a1-sheet--light .bg-art {
		opacity: 0.24;
	}

	.sky-scrim {
		position: absolute;
		inset: 0;
		z-index: 1;
		pointer-events: none;
		background: radial-gradient(
			ellipse 76% 44% at 50% 21%,
			rgba(255, 249, 240, 0.88) 0%,
			rgba(255, 249, 240, 0.68) 52%,
			rgba(255, 249, 240, 0) 100%
		);
	}

	.sheet-canvas {
		box-sizing: border-box;
		position: relative;
		z-index: 2;
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		padding: 2.3cqi 3.6cqi 3.1cqi;
	}

	/* 1. Верхня шапка */
	.top-header {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 1.75cqi;
	}

	.dept-line {
		margin: 0;
		font-size: 1.24cqi;
		font-weight: 700;
		color: var(--ink-dark);
		opacity: 0.9;
		line-height: 1.26;
		white-space: nowrap;
	}

	.partner-logos {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 3.6cqi;
		height: 8.4cqi;
		margin: 0.35cqi 0;
	}

	.logo-switch-btn {
		background: none;
		border: none;
		padding: 0;
		height: 100%;
		cursor: pointer;
		display: flex;
		align-items: center;
		transition: opacity 0.15s ease;
	}

	.logo-switch-btn:hover {
		opacity: 0.8;
	}

	.p-logo {
		height: 100%;
		width: auto;
		object-fit: contain;
		filter: drop-shadow(0 1px 2px rgba(255, 252, 245, 0.9));
	}

	.p-logo--pro {
		max-width: 28cqi;
		filter: contrast(1.4) drop-shadow(0 1px 2px rgba(255, 252, 245, 0.95));
	}

	.invite-line {
		margin: 0.25cqi 0 0;
		font-size: 2.22cqi;
		font-weight: 800;
		color: var(--accent-main);
		letter-spacing: 0.015em;
		line-height: 1.3;
		max-width: 88cqi;
	}

	.line-block {
		display: block;
	}

	/* 2. Назва вистави */
	.title-block {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		margin: 2.3cqi 0 2.4cqi;
		gap: 1.65cqi;
	}

	.main-title {
		margin: 0;
		font-size: 6.75cqi;
		font-weight: 900;
		line-height: 1.02;
		letter-spacing: -0.02em;
		color: var(--accent-main);
		text-shadow: 0 2px 14px rgba(255, 250, 240, 0.95);
		white-space: nowrap;
	}

	.subtitle-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 1.1cqi;
	}

	.pill-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.65cqi;
		background: var(--accent-main);
		color: #ffffff;
		padding: 0.6cqi 1.8cqi;
		border-radius: 999px;
		font-size: 1.98cqi;
		font-weight: 800;
		letter-spacing: 0.015em;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.14);
	}

	.pill-badge--outline {
		background: rgba(255, 250, 242, 0.92);
		color: var(--accent-main);
		border: 0.2cqi solid var(--accent-border);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
	}

	.pill-badge :global(.pill-icon) {
		width: 1.95cqi;
		height: 1.95cqi;
	}

	/* 3. Опис */
	.story-card {
		align-self: center;
		width: 100%;
		max-width: 90cqi;
		background: rgba(255, 250, 242, 0.85);
		backdrop-filter: blur(5px);
		border: 0.18cqi solid var(--accent-border);
		border-radius: 1.9cqi;
		padding: 1.8cqi 2.4cqi;
		box-shadow: 0 6px 22px rgba(45, 25, 12, 0.1);
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
	}

	.story-lead {
		margin: 0;
		font-size: 1.66cqi;
		font-weight: 600;
		line-height: 1.36;
		color: var(--ink-dark);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.95cqi;
	}

	.story-lead .line-block:first-child {
		white-space: nowrap;
	}

	/* Окремий візуальний контейнер для емоційного акценту */
	.highlights-card {
		align-self: center;
		margin-top: 1.45cqi;
		padding: 1.15cqi 2.6cqi;
		background: rgba(255, 249, 238, 0.9);
		backdrop-filter: blur(6px);
		border: 0.2cqi solid var(--accent-main);
		border-radius: 1.6cqi;
		box-shadow: 0 6px 20px rgba(45, 25, 12, 0.12);
		text-align: center;
	}

	.story-highlights {
		margin: 0;
		font-size: 1.88cqi;
		font-weight: 800;
		line-height: 1.32;
		color: var(--accent-main);
	}

	/* Окремий візуальний контейнер для вірша (ліворуч знизу, над бонусом) */
	.verse-card {
		align-self: flex-start;
		margin: 0 0 2.1cqi;
		width: 37cqi;
		box-sizing: border-box;
		padding: 1.1cqi 1.15cqi;
		background: rgba(255, 249, 238, 0.92);
		backdrop-filter: blur(8px);
		border: 0.2cqi solid var(--accent-border);
		border-left: 0.42cqi solid var(--accent-main);
		border-radius: 1.45cqi;
		box-shadow: 0 10px 24px rgba(30, 15, 8, 0.18);
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		text-align: left;
		gap: 0.24cqi;
		font-style: italic;
		font-size: 1.49cqi;
		font-weight: 700;
		line-height: 1.28;
		color: var(--ink-dark);
	}

	/* Окремий графічний блок бонусу (ліворуч від балкона, над розкладом) */
	.bonus-card {
		align-self: flex-start;
		display: flex;
		align-items: center;
		gap: 1.15cqi;
		margin-bottom: 2.1cqi;
		width: 37cqi;
		box-sizing: border-box;
		background: rgba(255, 250, 242, 0.94);
		backdrop-filter: blur(8px);
		border: 0.22cqi solid var(--accent-main);
		border-radius: 1.5cqi;
		padding: 1cqi 1.25cqi;
		box-shadow: 0 10px 26px rgba(30, 15, 8, 0.2);
	}

	.bonus-icon-badge {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 4.7cqi;
		height: 4.7cqi;
		border-radius: 1.15cqi;
		background: var(--accent-main);
		color: #ffffff;
		flex-shrink: 0;
	}

	.bonus-icon-badge :global(.bonus-icon) {
		width: 2.65cqi;
		height: 2.65cqi;
	}

	.bonus-body {
		display: flex;
		flex-direction: column;
		gap: 0.25cqi;
		min-width: 0;
	}

	.bonus-eyebrow {
		font-size: 1.15cqi;
		font-weight: 900;
		letter-spacing: 0.06em;
		color: var(--accent-main);
		text-transform: uppercase;
	}

	.bonus-text {
		font-size: 1.42cqi;
		font-weight: 700;
		line-height: 1.28;
		color: var(--ink-dark);
		text-align: left;
	}

	/* Вільний простір для Санти в небі та балкона з Ромео і Джульєттою */
	.art-spacer {
		flex: 1;
		min-height: 1.5cqi;
	}

	/* 4. Нижній ряд: Розклад + QR в один горизонтальний ряд */
	.bottom-row {
		display: flex;
		flex-direction: row;
		align-items: stretch;
		justify-content: space-between;
		gap: 2cqi;
		width: 100%;
	}

	.schedule-card {
		flex: 1.15;
		min-width: 0;
		background: rgba(255, 250, 242, 0.94);
		backdrop-filter: blur(8px);
		border: 0.24cqi solid var(--accent-main);
		border-radius: 1.6cqi;
		padding: 1.2cqi 1.5cqi;
		box-shadow: 0 10px 26px rgba(30, 15, 8, 0.2);
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		justify-content: center;
	}

	.schedule-head {
		display: flex;
		align-items: center;
		gap: 0.6cqi;
		font-size: 1.5cqi;
		font-weight: 900;
		letter-spacing: 0.05em;
		color: var(--accent-main);
		margin-bottom: 0.85cqi;
	}

	.schedule-head :global(.sched-icon) {
		width: 1.7cqi;
		height: 1.7cqi;
	}

	.schedule-grid {
		display: flex;
		flex-direction: column;
		gap: 0.7cqi;
	}

	.show-day-box {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.85cqi;
		padding: 0.55cqi 1cqi;
		background: #ffffff;
		border: 0.15cqi solid var(--accent-border);
		border-radius: 1cqi;
	}

	.show-date {
		font-size: 2.3cqi;
		font-weight: 900;
		color: var(--ink-dark);
		white-space: nowrap;
	}

	.show-times {
		display: flex;
		align-items: center;
		gap: 0.55cqi;
	}

	.show-time-pill {
		background: var(--accent-main);
		color: #ffffff;
		font-size: 2.15cqi;
		font-weight: 900;
		padding: 0.3cqi 0.95cqi;
		border-radius: 0.75cqi;
		letter-spacing: 0.02em;
	}

	.qr-card {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 1.3cqi;
		background: rgba(255, 250, 242, 0.95);
		backdrop-filter: blur(8px);
		border: 0.24cqi solid var(--accent-main);
		border-radius: 1.6cqi;
		padding: 0.55cqi 1.4cqi 0.55cqi 0.55cqi;
		box-shadow: 0 10px 26px rgba(30, 15, 8, 0.2);
		box-sizing: border-box;
	}

	.qr-code-img {
		width: 14.5cqi;
		height: 14.5cqi;
		border-radius: 1cqi;
		display: block;
		flex-shrink: 0;
		background: #ffffff;
	}

	.qr-meta {
		display: flex;
		flex-direction: column;
		gap: 0.5cqi;
		min-width: 0;
	}

	.qr-caption {
		font-size: 1.85cqi;
		font-weight: 900;
		color: var(--accent-main);
		letter-spacing: 0.03em;
		line-height: 1.2;
	}

	.qr-url {
		font-size: 1.22cqi;
		font-weight: 600;
		color: var(--ink-muted);
		line-height: 1.3;
	}

	.a1-sheet--clean .sky-scrim {
		background: radial-gradient(ellipse 78% 26% at 50% 13%, rgba(255, 249, 240, 0.86) 0%, rgba(255, 249, 240, 0.62) 55%, rgba(255, 249, 240, 0) 100%);
	}
	.a1-sheet--clean .show-day-box { padding: 0.72cqi 1.05cqi; }
	.a1-sheet--clean .show-date { font-size: 2.15cqi; }
	.a1-sheet--clean .show-time-pill { font-size: 1.95cqi; padding: 0.3cqi 0.78cqi; }

	@media print {
		.a1-toolbar {
			display: none !important;
		}

		.a1-poster-frame {
			max-width: none !important;
			border: none !important;
			border-radius: 0 !important;
			box-shadow: none !important;
		}

		.a1-sheet,
		.a1-sheet * {
			-webkit-print-color-adjust: exact !important;
			print-color-adjust: exact !important;
		}

		.a1-sheet {
			height: 100% !important;
			max-height: 100dvh !important;
			width: auto !important;
			max-width: 100vw !important;
			aspect-ratio: 594 / 841 !important;
			margin: 0 auto !important;
			page-break-inside: avoid !important;
			break-inside: avoid !important;
		}
	}
</style>
