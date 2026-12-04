<script lang="ts">
	import { resolve } from "$app/paths";
	import { t } from "svelte-i18n";
	import { Play, Image as ImageIcon, ExternalLink } from "@lucide/svelte";
	import { parseVideoUrl } from "#lib/utils/videoEmbed";

	export interface ContentCardItem {
		id: string;
		slug?: string;
		title: string;
		date: string;
		category: string;
		excerpt: string;
		/** Заповнюється articles.ts; компонент його не читає, але дані його несуть. */
		 
		color: string;
		coverUrl: string;
		/**
		 * `object-position` обкладинки — яку частину знімка показати в картці.
		 *
		 * Потрібне, бо картка ВИСОКА, а знімки здебільшого широкі: `cover`
		 * обрізає їх по боках, і типова середина не завжди влучає. На новині
		 * 4 вересня 2026 автор просив зсунути знімок, і з першого разу я взяв
		 * напрям навпаки: більший відсоток веде вікно праворуч ПО ЗНІМКУ, а
		 * сам знімок від того їде ліворуч. Тому число тут беруть не на око, а
		 * з положення людей у кадрі — розрахунок стоїть біля значення в
		 * `config/codeNews.ts`.
		 *
		 * Немає поля — картка кадрує по центру, як усі новини з бази.
		 */
		coverPosition?: string;
		/** For static pages that have a full path already */
		href?: string;
		/** Whether the link points to an external site */
		isExternal?: boolean;
		/**
		 * Посилання на відео. Картка грає його НА МІСЦІ ЗОБРАЖЕННЯ, не відкриваючи
		 * новину. Плеєр з'являється лише за кліком: шість iframe у каруселі
		 * одразу — це і продуктивність, і приватність під нуль.
		 */
		videoUrl?: string;
	}

	interface Props {
		item: ContentCardItem;
		variant: 'carousel' | 'grid' | 'list';
		index: number;
		isActive?: boolean;
		/** URL segment for card links, e.g. 'news' → /news/{slug} */
		/** Звужено до двох значень: обидва відповідають реальним маршрутам,
		    і завдяки цьому resolve() нижче може їх перевірити на типах. */
		linkPrefix?: 'news' | 'projects';
		/** "Read more" button text */
		readMoreLabel?: string;
		/** data-testid prefix for all card elements */
		testIdPrefix?: string;
	}

	// item.color заповнює articles.ts і несуть дані картки, але сам компонент
	// його не читає — колір бере CSS. Прибрати з типу не можна: TypeScript
	// одразу відхилить об'єкт, який будує сервіс.
	// eslint-disable-next-line svelte/no-unused-props
	let {
		item, variant, index, isActive = false,
		linkPrefix = 'news',
		readMoreLabel = 'Read more',
		testIdPrefix = 'content',
	}: Props = $props();

	const link = $derived(
		item.href ??
			(linkPrefix === 'projects'
				? resolve('/projects/[slug]', { slug: item.slug ?? item.id })
				: resolve('/news/[id]', { id: item.slug ?? item.id }))
	);
	const linkTarget = $derived(item.isExternal ? '_blank' : undefined);
	const linkRel = $derived(item.isExternal ? 'noopener noreferrer' : undefined);
	// Кнопка з'являється лише для посилання, яке ми справді розпізнали як
	// відео: інакше вона обіцяла б відео там, де його немає.
	const video = $derived(parseVideoUrl(item.videoUrl));
	const hasVideo = $derived(video !== null);

	/**
	 * Плеєр у картці — лише після кліку.
	 *
	 * Поки він відкритий, картка перестає бути посиланням: розтягнута область
	 * кліку ховається (`is-playing`), інакше вона лежала б поверх iframe і
	 * перехоплювала б кожен клік по плеєру.
	 */
	let playing = $state(false);
	const showPlayer = $derived(playing && video?.embeddable === true);

	// Картка може переїхати на інший елемент списку (карусель перевикористовує
	// компоненти) — тоді плеєр попереднього мусить згорнутися.
	$effect(() => {
		void item.id;
		playing = false;
	});
</script>

<!--
	Кнопка відео — накладкою в лівому верхньому куті зображення.

	Вона лежить УСЕРЕДИНІ посилання картки, і це наслідок свідомого рішення, а не
	недогляд: `AGENTS.md` («Клікабельність карток») вимагає, щоб уся картка була
	єдиним `<a>` без `::after` хаків. Кнопка гасить спливання (`preventDefault` +
	`stopPropagation`), тож натискання по ній не веде на сторінку новини.

	Тут довго стояв протилежний коментар — що картка це `<div>` з розтягнутим
	`::after`, бо інакше axe завалить збірку правилом `nested-interactive`.
	Обидва твердження застаріли після 32af46d, і друге ще й хибне: заміряно
	2026-08-31 на головній — правило `nested-interactive` ЗАПУСКАЛОСЬ і порушень
	не знайшло при 15 таких кнопках (0 порушень axe усього). Svelte у dev теж
	мовчить: 390 карток, 0 меж помилки. Ламає сторінку інший випадок — `<a>`
	всередині `<a>`; його стереже `e2e/nested-interactive.spec.ts`, і виняток для
	цієї кнопки там названий поіменно.

	Для Instagram і Facebook плеєра немає — там це посилання в нову вкладку, з
	іншою іконкою, щоб було видно заздалегідь.
-->
{#snippet videoControl(idBase: string)}
	{#if video?.embeddable}
		<!--
			Підпис лишається ЛИШЕ поки грає обкладинка.

			Доти напис «Відео» стояв в обох станах, і поки грало відео кнопка
			казала «Відео», а робила протилежне — повертала обкладинку. Іконка при
			цьому була правильна (зображення), тобто підпис суперечив і їй, і дії.

			Тепер у стані «грає» лишається сама іконка. Ім'я для читалки не
			зникає — його несе `aria-label`, і воно теж залежить від стану
			(«показати обкладинку» / «переглянути відео»).
		-->
		<button
			type="button"
			class="video-control"
			class:video-control--icon-only={playing}
			onclick={(e) => {
				e.preventDefault();
				e.stopPropagation();
				playing = !playing;
			}}
			aria-label={playing ? $t('common.showCover') : $t('common.watchVideo')}
			data-testid={`${idBase}-video-btn-${index}`}
		>
			{#if playing}
				<ImageIcon size={14} aria-hidden="true" />
			{:else}
				<Play size={14} aria-hidden="true" />
				<span class="video-control__text">{$t('common.hasVideo')}</span>
			{/if}
		</button>
	{:else if video}
		<button
			type="button"
			class="video-control"
			onclick={(e) => {
				e.preventDefault();
				e.stopPropagation();
				window.open(video.url, '_blank', 'noopener,noreferrer');
			}}
			aria-label={$t('common.watchVideo')}
			data-testid={`${idBase}-video-link-${index}`}
		>
			<ExternalLink size={14} aria-hidden="true" />
			<span class="video-control__text">{$t('common.hasVideo')}</span>
		</button>
	{/if}
{/snippet}

<!--
	Вміст медіа-слота: плеєр або зображення. Один сніпет на всі чотири варіанти
	картки — інакше правило «плеєр стає на місце фото» довелося б повторити
	чотири рази й воно розійшлося б на першій же правці.
-->
{#snippet cardMedia(imgClass: string, imgTestId: string | undefined, idBase: string)}
	{#if showPlayer && video}
		<iframe
			src="{video.embedUrl}?autoplay=1"
			title={item.title}
			class="card-player"
			allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
			allowfullscreen
			referrerpolicy="strict-origin-when-cross-origin"
			data-testid={imgTestId ? `${imgTestId}-player` : undefined}
		></iframe>
	{:else}
		<img
			src={item.coverUrl}
			alt={item.title}
			class={imgClass}
			draggable="false"
			style={item.coverPosition ? `object-position: ${item.coverPosition}` : ''}
			data-testid={imgTestId}
		/>
	{/if}
	{@render videoControl(idBase)}
{/snippet}

<!-- Коли зображення немає взагалі, накладку класти нікуди — тоді позначка
     йде в рядок метаданих поруч із категорією й датою. -->
{#snippet videoBadgeMeta(idBase: string)}
	{#if hasVideo && !item.coverUrl}
		<span class="tag video-badge" data-testid={`${idBase}-video-badge-${index}`}>
			<Play size={12} aria-hidden="true" />
			{$t('common.hasVideo')}
		</span>
	{/if}
{/snippet}


<!--
	УСЯ картка є єдиним тегом <a> (як .deps__card у DepartmentsSection),
	а кнопка «Детальніше» всередині — <span> зі стилізацією кнопки.
	Це задумано навмисно: клік по будь-якій точці картки (зображенню, заголовку,
	тексту чи кнопці) здійснює перехід на сторінку новини чи проєкту.
	НЕ повертати <div> з окремим <a> всередині!
-->
{#if variant === 'carousel'}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a href={link} target={linkTarget} rel={linkRel} class="focus-card" class:is-active={isActive} class:is-playing={showPlayer} data-testid="{testIdPrefix}-card-{index}">
		{#if item.coverUrl}
			<div class="focus-card__img-wrap" data-testid="{testIdPrefix}-card-img-container-{index}">
				{@render cardMedia('focus-card__img', `${testIdPrefix}-card-img-${index}`, `${testIdPrefix}-card`)}
			</div>
		{/if}
		<div class="focus-card__content" data-testid="{testIdPrefix}-card-panel-{index}">
			<div class="focus-card__meta" data-testid="{testIdPrefix}-card-meta-{index}">
				{#if item.category}
					<span class="tag" data-testid="{testIdPrefix}-card-tag-{index}">{item.category}</span>
				{/if}
				{#if item.date}
					<time class="date" data-testid="{testIdPrefix}-card-date-{index}">{item.date}</time>
				{/if}
				{@render videoBadgeMeta(`${testIdPrefix}-card`)}
			</div>
			<h3 class="focus-card__title" data-testid="{testIdPrefix}-card-title-{index}">{item.title}</h3>
			<p class="focus-card__excerpt" data-testid="{testIdPrefix}-card-excerpt-{index}">{item.excerpt}</p>
			<span class="btn-more card-link" data-testid="{testIdPrefix}-readmore-link-{index}">{readMoreLabel}{#if item.isExternal}&nbsp;↗{/if}</span>
		</div>
	</a>

{:else if variant === 'grid'}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a href={link} target={linkTarget} rel={linkRel} class="grid-card" class:is-playing={showPlayer} data-testid="{testIdPrefix}-grid-card-{index}">
		{#if item.coverUrl}
			<div class="grid-card__img-wrap" data-testid="{testIdPrefix}-grid-img-{index}">
				{@render cardMedia('grid-card__img', undefined, `${testIdPrefix}-grid`)}
			</div>
		{/if}
		<div class="focus-card__content" data-testid="{testIdPrefix}-grid-panel-{index}">
			<div class="focus-card__meta">
				{#if item.category}
					<span class="tag">{item.category}</span>
				{/if}
				{#if item.date}
					<time class="date">{item.date}</time>
				{/if}
				{@render videoBadgeMeta(`${testIdPrefix}-grid`)}
			</div>
			<h3 class="focus-card__title">{item.title}</h3>
			<p class="focus-card__excerpt">{item.excerpt}</p>
			<span class="btn-more card-link" data-testid="{testIdPrefix}-grid-link-{index}">{readMoreLabel}{#if item.isExternal}&nbsp;↗{/if}</span>
		</div>
	</a>

{:else}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a href={link} target={linkTarget} rel={linkRel} class="list-item desktop-list" class:is-playing={showPlayer} data-testid="{testIdPrefix}-list-item-{index}">
		{#if item.coverUrl}
			<div class="list-item__img-wrap" data-testid="{testIdPrefix}-list-img-{index}">
				{@render cardMedia('list-item__img', undefined, `${testIdPrefix}-list`)}
			</div>
		{/if}
		<div class="list-item__body" data-testid="{testIdPrefix}-list-body-{index}">
			<div class="focus-card__meta">
				{#if item.category}
					<span class="tag">{item.category}</span>
				{/if}
				{#if item.date}
					<time class="date">{item.date}</time>
				{/if}
				{@render videoBadgeMeta(`${testIdPrefix}-list`)}
			</div>
			<h3 class="list-item__title">{item.title}</h3>
			<p class="list-item__excerpt">{item.excerpt}</p>
		</div>
		<span class="btn-more list-item__link card-link" data-testid="{testIdPrefix}-list-link-{index}">{readMoreLabel}{#if item.isExternal}&nbsp;↗{/if}</span>
	</a>

	<!-- Mobile version of list that uses grid styles -->
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a href={link} target={linkTarget} rel={linkRel} class="grid-card mobile-list-as-grid" class:is-playing={showPlayer} data-testid="{testIdPrefix}-mobile-list-item-{index}">
		{#if item.coverUrl}
			<div class="grid-card__img-wrap" data-testid="{testIdPrefix}-mobile-list-img-{index}">
				{@render cardMedia('grid-card__img', undefined, `${testIdPrefix}-mobile-list`)}
			</div>
		{/if}
		<div class="focus-card__content" data-testid="{testIdPrefix}-mobile-list-panel-{index}">
			<div class="focus-card__meta">
				{#if item.category}
					<span class="tag">{item.category}</span>
				{/if}
				{#if item.date}
					<time class="date">{item.date}</time>
				{/if}
				{@render videoBadgeMeta(`${testIdPrefix}-mobile-list`)}
			</div>
			<h3 class="focus-card__title">{item.title}</h3>
			<p class="focus-card__excerpt">{item.excerpt}</p>
			<span class="btn-more card-link" data-testid="{testIdPrefix}-mobile-list-link-{index}">{readMoreLabel}{#if item.isExternal}&nbsp;↗{/if}</span>
		</div>
	</a>
{/if}

<style>
	/* Позначка «Відео» в рядку метаданих — запасний варіант, коли зображення
	   немає й накладку класти нікуди. */
	.video-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}

	/*
	 * Уся картка є єдиним посиланням <a> (як у DepartmentsSection),
	 * тож усе всередині природно веде на сторінку новини/проєкту.
	 */
	.focus-card,
	.grid-card,
	.list-item {
		cursor: pointer;
	}

	/* Поки грає відео, картка перестає бути посиланням: інакше розтягнута
	   область лежала б поверх плеєра й з'їдала кожен клік по ньому. */
	/*
	   Під час перегляду відео накриття НЕ знімається — піднімається сам плеєр.

	   Раніше тут стояло `display: none`, і поки відео грало, картка переставала
	   відкривати новину звідусіль, окрім самої кнопки «читати далі». Тобто
	   вмикання відео мовчки забирало клікабельність усієї картки — і тексту, до
	   якого плеєр стосунку не має.

	   Тепер над накриттям (z-index: 1) опиняється лише слот із плеєром: його
	   власні керування (пауза, гучність, повний екран) працюють, а заголовок,
	   опис і поля навколо ведуть у новину, як і без відео.
	*/
	.is-playing .focus-card__img-wrap,
	.is-playing .grid-card__img-wrap,
	.is-playing .list-item__img-wrap {
		z-index: 2;
	}

	/* Кнопка відео — накладкою в лівому верхньому куті зображення. */
	.video-control {
		position: absolute;
		top: 0.6rem;
		left: 0.6rem;
		z-index: 2;
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.3rem 0.7rem;
		border: none;
		border-radius: var(--radius-full);
		background: var(--accent-primary);
		color: var(--text-on-accent);
		font-family: var(--font-heading);
		font-size: 0.7rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		cursor: pointer;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
		transition: transform var(--transition-fast), background var(--transition-fast);
	}

	/*
	 * Без підпису кнопка мусить лишитися ціллю дотику 24×24
	 * (WCAG 2.2 SC 2.5.8, ACCESSIBILITY-v9 § 8). Іконка 14px із паддінгом
	 * 0.3rem дала б 23.6px по висоті — тобто на чверть пікселя менше за
	 * мінімум, і гейт `e2e/touch-targets.spec.ts` це ловить. Тому в стані
	 * «лише іконка» розмір задається явно, а `border-radius: var(--radius-full)`
	 * вище робить із неї круг.
	 */
	.video-control--icon-only {
		width: 26px;
		height: 26px;
		padding: 0;
		gap: 0;
		justify-content: center;
	}

	.video-control:hover,
	.video-control:focus-visible {
		transform: scale(1.05);
	}

	/* Плеєр стає рівно на місце зображення. */
	.card-player {
		width: 100%;
		height: 100%;
		border: 0;
		display: block;
		background: var(--palette-black);
	}

	/* ─── Carousel card ──────────────────────────────────── */
	.focus-card {
		/* Опора для розтягнутого посилання й кнопки відео. */
		position: relative;
		flex: 0 0 var(--focus-card-width, 600px);
		height: 400px;
		background: var(--color-surface);
		border-radius: 40px;
		display: flex;
		overflow: hidden;
		transition: all 0.7s cubic-bezier(0.16, 1, 0.3, 1);
		opacity: 1;
		transform: scale(0.85);
		box-shadow: 0 20px 40px rgba(0, 0, 0, 0.05);
		border: var(--hairline-width) solid rgba(0, 0, 0, 0.03);
		text-decoration: none;
		color: inherit;
	}

	.focus-card:not(.is-active) .focus-card__img-wrap { opacity: 0.45; transition: opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1); }

	.focus-card.is-active {
		opacity: 1;
		transform: scale(1);
		box-shadow: 0 40px 80px rgba(0, 0, 0, 0.12);
	}

	.focus-card__img-wrap {
		flex: 0 0 40%;
		display: flex;
		align-items: center;
		justify-content: center;
		position: relative;
		overflow: hidden;
	}

	.focus-card__img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	/* ─── Shared card content (carousel + grid) ─────────── */
	.focus-card__content {
		padding: 1.5rem 2.25rem;
		display: flex;
		flex-direction: column;
		justify-content: center;
		flex: 1; min-width: 0;
	}

	.focus-card__meta {
		display: flex; align-items: center;
		gap: 0.75rem; margin-bottom: 0.65rem;
		flex-wrap: wrap;
	}

	.tag {
		/* Другий акцент теми, як і кнопки «усі …»: у темній темі плашка бере
		   колір заголовка, а не жовтий акцент решти елементів. */
		background: var(--accent-alt);
		color: var(--text-on-accent);
		padding: 0.35rem 0.9rem;
		border-radius: var(--radius-full);
		font-size: 0.75rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.date {
		font-size: 0.88rem;
		color: var(--color-muted-text);
		font-weight: 500;
		white-space: nowrap; flex-shrink: 0;
	}

	.focus-card__title {
		font-family: var(--font-heading);
		font-size: 1.35rem;
		font-weight: 800;
		color: var(--text-title);
		line-height: 1.3;
		margin-bottom: 0.65rem;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3; line-clamp: 3;
		overflow: hidden;
		word-break: normal; overflow-wrap: break-word;
		padding-bottom: 0.05em;
	}

	.focus-card__excerpt {
		color: var(--color-body-text);
		/* `pre-line`: абзаци статті лишаються окремими рядками, як на її
		   сторінці. Без цього браузер стискає переноси в пробіли, і опис
		   читається суцільною стрічкою. */
		white-space: pre-line; font-size: 0.92rem;
		line-height: 1.45;
		margin-bottom: 1.15rem;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 6; line-clamp: 6;
		overflow: hidden; flex-shrink: 0;
	}

	.btn-more {
		background: var(--accent-primary);
		color: var(--text-on-accent);
		/* Обводка задається темою (`--btn-accent-border`), а не тут: у світлих
		   темах вона прозора, у темній окреслює пігулку, що інакше зливалася б
		   краями з графітом. */
		border: var(--btn-accent-border-width) solid var(--btn-accent-border);
		text-decoration: none;
		padding: 0.6rem 1.4rem;
		border-radius: var(--radius-full);
		font-weight: 700; font-size: 0.88rem;
		width: fit-content;
		transition: box-shadow 0.3s ease, filter 0.3s ease;
		display: inline-flex;
		align-items: center;
	}

	.focus-card:hover .btn-more,
	.grid-card:hover .btn-more,
	.list-item:hover .btn-more,
	.btn-more:hover {
		box-shadow: 0 8px 25px color-mix(in srgb, var(--accent-primary), transparent 60%);
		filter: brightness(1.05);
	}

	/* ─── Grid card ──────────────────────────────────────── */
	.grid-card {
		/* Опора для розтягнутого посилання й кнопки відео. */
		position: relative;
		background: var(--color-surface);
		border-radius: 32px;
		overflow: hidden;
		display: flex;
		flex-direction: row;
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.05);
		border: var(--hairline-width) solid color-mix(in srgb, var(--text-title), transparent 92%);
		transition: border-color 0.3s ease, box-shadow 0.3s ease;
		min-height: 280px;
		text-decoration: none;
		color: inherit;
	}

	.grid-card:hover {
		border-color: var(--accent-primary);
		box-shadow: 0 15px 45px color-mix(in srgb, var(--accent-primary), transparent 80%), 0 0 0 2px color-mix(in srgb, var(--accent-primary), transparent 60%);
	}

	.grid-card__img-wrap {
		/* Опора для накладки-позначки. */
		position: relative;
		flex: 0 0 35%;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}

	.grid-card__img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.grid-card .focus-card__content {
		padding: 1.5rem 2rem;
		display: flex;
		flex-direction: column;
		justify-content: center;
		flex: 1;
		min-width: 0;
	}

	.grid-card .focus-card__title {
		font-size: 1.05rem;
		line-height: 1.5;
		margin-bottom: 0.75rem;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}

	.grid-card .focus-card__excerpt {
		font-size: 0.8rem;
		line-height: 1.5;
		margin-bottom: 1rem;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.mobile-list-as-grid {
		display: none;
	}

	/* ─── List item ──────────────────────────────────────── */
	.list-item {
		/* Опора для розтягнутого посилання й кнопки відео. */
		position: relative;
		display: flex;
		align-items: center;
		gap: 2rem;
		background: var(--color-surface);
		border-radius: 24px;
		overflow: hidden;
		box-shadow: 0 4px 20px rgba(0, 0, 0, 0.04);
		border: var(--hairline-width) solid color-mix(in srgb, var(--text-title), transparent 92%);
		transition: border-color 0.2s ease, box-shadow 0.2s ease;
		padding-left: 32px;
		padding-right: 32px;
		text-decoration: none;
		color: inherit;
	}

	.list-item:hover {
		border-color: var(--accent-primary);
		box-shadow: 0 10px 35px color-mix(in srgb, var(--accent-primary), transparent 80%), 0 0 0 2px color-mix(in srgb, var(--accent-primary), transparent 60%);
	}

	.list-item__img-wrap {
		/* Опора для накладки-позначки. */
		position: relative;
		width: 90px;
		aspect-ratio: 9 / 16;
		height: auto;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		border-radius: 12px;
		margin: 1rem 0;
	}

	.list-item__img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.list-item__body {
		flex: 1;
		min-width: 0;
		padding: 1.25rem 0;
	}

	.list-item__body .focus-card__meta {
		margin-bottom: 0.5rem;
	}

	.list-item__title {
		font-family: var(--font-heading);
		font-size: 1.15rem;
		font-weight: 700;
		color: var(--text-title);
		line-height: 1.3;
		margin-bottom: 0.4rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.list-item__excerpt {
		color: var(--color-body-text);
		white-space: pre-line;
		font-size: 0.9rem;
		line-height: 1.5;
		opacity: 0.75;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.list-item__link {
		flex-shrink: 0;
		white-space: nowrap;
	}

	/* ─── Responsive ─────────────────────────────────────── */
	@media (max-width: 1024px) {
		.focus-card__content {
			padding: 2rem;
		}
	}

	@media (max-width: 1024px) {
		.focus-card {
			flex-direction: row;
			height: auto;
			min-height: 280px;
			flex: 0 0 var(--focus-card-width, 85vw);
			border-radius: 24px;
		}
		.focus-card__img-wrap {
			flex: 0 0 35%;
			width: auto;
		}
		.focus-card__content {
			padding: 1.25rem 1.5rem;
			justify-content: center;
		}
		.focus-card__title {
			font-size: 1.15rem;
			line-height: 1.5;
			margin-bottom: 0.5rem;
			-webkit-line-clamp: 3;
			line-clamp: 3;
		}
		.focus-card__excerpt {
			display: none;
		}
		.focus-card__meta {
			margin-bottom: 0.75rem;
			gap: 0.5rem;
			flex-wrap: wrap;
		}

		.grid-card {
			flex-direction: row;
			height: auto;
			min-height: 200px;
			border-radius: 20px;
		}
		.grid-card__img-wrap {
			flex: 0 0 30%;
			width: auto;
		}
		.grid-card .focus-card__content {
			padding: 1rem 1.25rem;
			justify-content: center;
		}
		.grid-card .focus-card__title {
			font-size: 1rem;
			line-height: 1.5;
			margin-bottom: 0.4rem;
			-webkit-line-clamp: 3;
			line-clamp: 3;
		}
		.grid-card .focus-card__excerpt {
			display: none;
		}

		.desktop-list {
			display: none !important;
		}
		.mobile-list-as-grid {
			display: flex !important;
		}

		.list-item {
			padding-right: 1rem;
			gap: 1rem;
			border-radius: 16px;
		}
		.list-item__img-wrap {
			width: 70px;
		}
		.list-item__body {
			padding: 1rem 0;
		}
		.list-item__title {
			font-size: 0.95rem;
			white-space: normal;
			display: -webkit-box;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			-webkit-box-orient: vertical;
		}
		.list-item__excerpt {
			font-size: 0.8rem;
		}

		.tag {
			padding: 0.25rem 0.6rem;
			font-size: 0.6rem;
		}
		.date {
			font-size: 0.75rem;
		}
		.btn-more {
			padding: 0.5rem 1rem;
			font-size: 0.8rem;
			border-radius: var(--radius-full);
			margin-top: 0.5rem;
		}
	}
</style>
