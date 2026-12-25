<script lang="ts">
	import { evenRows } from '#lib/utils/evenRows';
	import GraduateAvatarRow from '#lib/components/GraduateAvatarRow.svelte';
	import GalaxyMarks from './GalaxyMarks.svelte';
	import CountryFlag from '#lib/components/icons/CountryFlag.svelte';
	import GalaxyLineageBranch from './GalaxyLineageBranch.svelte';
	import { groupByYear, type GalaxyRow } from './galaxyRow';

	/**
	 * Рядки сторінки-переліку: або згруповані за роками, або поспіль.
	 *
	 * ## Чому ОДИН компонент на два режими, а не два
	 *
	 * У репертуарі майстра хронологія й список — окремі файли, і там це виправдано:
	 * рядки в них справді різні. Тут навпаки — рядок однаковий до пікселя, бо в
	 * цьому й був сенс спільної форми (див. `GalaxyRow`). Різниця РІВНО одна: рік
	 * стоїть заголовком над групою рядків або першою коміркою в самому рядку.
	 *
	 * Два файли з однаковим тілом рядка означали б, що правка відступу в одному
	 * не доходить до другого — а перемикач між ними стоїть поруч, і розходження
	 * видно з першого натискання. Тому логічне «або-або» тут і є прапорцем.
	 *
	 * ## Чому рік у списку, а не в хронології
	 *
	 * У хронології рік уже названий заголовком, і повторювати його в кожному
	 * рядку — це той самий напис двічі в одному полі зору. Замість нього крапка:
	 * вона позначає рядок як пункт під роком, і саме за нею око тримає лінію.
	 * У списку заголовків немає, тож рік мусить бути в рядку — інакше режим
	 * перестає відповідати на «коли».
	 */
	interface Props {
		rows: readonly GalaxyRow[];
		/** `true` — заголовки років; `false` — рівний перелік із роком у рядку. */
		grouped: boolean;
		/**
		 * Початок `data-testid`. Свій на кожній сторінці: `e2e/testid.spec.ts`
		 * вимагає унікальності в межах сторінки, а рядків тут сотні.
		 */
		testIdPrefix: string;
		/**
		 * Скільки мініатюр показувати в рядку.
		 *
		 * Менше за плитку: рядок віддає обличчям власну колонку сітки, а не всю
		 * ширину картки. Шість — те саме число, що в репертуарі майстра, де рядок
		 * такої самої будови.
		 */
		maxFaces?: number;
		/** Верхні спеціальні секції (наприклад, «Поточні групи», «Потребують уточнення») */
		topSections?: readonly {
			id: string; title: string; rows: readonly GalaxyRow[]; emptyText?: string; showIfEmpty?: boolean;
		}[];
		/** Рядки, що завжди йдуть першими (legacy fallback) */
		topRows?: readonly GalaxyRow[];
		/** Заголовок верхнього блоку в хронології */
		topSectionTitle?: string;
	}

	let {
		rows,
		grouped,
		testIdPrefix,
		maxFaces = 6,
		topSections,
		topRows,
		topSectionTitle
	}: Props = $props();

	const byYear = $derived(groupByYear(rows, (r) => r.year));
</script>

{#snippet row(item: GalaxyRow)}
	<li class="grow" data-testid="{testIdPrefix}-row-{item.key}">
		{#if grouped}
			<span class="grow__dot" aria-hidden="true"></span>
		{:else}
			<span class="grow__year">{item.yearLabel ?? item.year}</span>
		{/if}

		<span class="grow__main">
			{#if grouped && item.lineageTree?.type === 'fork'}
				<GalaxyLineageBranch tree={item.lineageTree} mode="fork" testIdPrefix="{testIdPrefix}-row-{item.key}">
					{#snippet primary()}
						<a class="grow__link" href={item.href} data-testid="{testIdPrefix}-row-link-{item.key}"><span class="grow__title">{item.title}</span></a>
						{#if item.badge}<span class="grow__badge" data-testid="{testIdPrefix}-row-badge-{item.key}">{item.badge}</span>{/if}
					{/snippet}
				</GalaxyLineageBranch>
				{#if item.subtitle}<span class="grow__subtitle">{item.subtitle}</span>{/if}
			{:else}
				{#if grouped && item.lineageTree?.type === 'merger'}
					<GalaxyLineageBranch tree={item.lineageTree} mode="merger" testIdPrefix="{testIdPrefix}-row-{item.key}" />
				{/if}
				<a class="grow__link" href={item.href} data-testid="{testIdPrefix}-row-link-{item.key}"><span class="grow__title">{item.title}</span></a>
				{#if item.subtitle}<span class="grow__subtitle">{item.subtitle}</span>{/if}
				{#if !grouped && item.lineageSubtitle}<span class="grow__lineage-sub" data-testid="{testIdPrefix}-row-lineage-sub-{item.key}">{item.lineageSubtitle}</span>{/if}
				{#if item.badge}<span class="grow__badge" data-testid="{testIdPrefix}-row-badge-{item.key}">{item.badge}</span>{/if}
				{#if grouped && item.lineageTree?.type === 'split'}
					<GalaxyLineageBranch tree={item.lineageTree} mode="split" testIdPrefix="{testIdPrefix}-row-{item.key}" />
				{/if}
			{/if}
		</span>

		<!--
			Склад — ВЛАСНА колонка сітки, а не рядок під назвою: четвертим елементом
			обличчя падали на другий поверх і розтягували рядок удвічі. На вузькому
			контейнері колонка з'їжджає вниз сама — так само, як плашки праворуч.

			Порожньої комірки-заповнювача тут НЕМА, і це рішення лишається: заповнювач
			коштував би 733 зайвих вузли на сторінці вистав — заміряно.

			Але міркування, яким його колись обґрунтували, було НЕПРАВИЛЬНЕ. Тут
			стояло: «остання колонка оголошена `auto`, тож без вмісту вона
			стискається в нуль, і плашки лишаються на правому краї байдуже, третьою
			вони стали чи четвертою». Колонка справді стискається в нуль — а от
			ПРОМІЖОК між колонками ні. Заміряно 2026-09-11 на переліку фестивалів:
			у рядків без облич плашки й прапор стояли на 12 px лівіше за решту —
			рівно на ширину проміжку, — і автор побачив це як невирівняні прапори.

			Тому плашки прив'язані до ОСТАННЬОЇ колонки явно (`grid-column: -2 / -1`
			у стилях), а не покладаються на те, якою за ліком вони опинилися.
		-->
		{#if item.memberIds?.length}
			<span class="grow__cast">
				<GraduateAvatarRow
					ids={item.memberIds}
					testIdPrefix="{testIdPrefix}-cast-{item.key}"
					max={maxFaces}
					inline
				/>
			</span>
		{/if}

		<span class="grow__marks" {@attach evenRows}>
			<!-- Роки підписом — лише коли їх більше за один; чому, див. `yearLabel`. -->
			{#if grouped && item.yearLabel && item.yearLabel !== String(item.year)}
				<span class="grow__years">{item.yearLabel}</span>
			{/if}
			<GalaxyMarks marks={item.marks ?? []} testIdPrefix="{testIdPrefix}-row-{item.key}" />

			<!--
				Прапори — САМИМИ ОСТАННІМИ, після плашок: так вони стоять у переліку
				фестивалів на сторінці викладача, і правий край рядків лишається
				однаковим у всіх розділах галактики.
			-->
			{#if item.flags?.length}
				<span class="grow__flags" data-testid="{testIdPrefix}-flags-container-{item.key}">
					{#each item.flags as flag (flag.code)}
						<CountryFlag code={flag.code} title={flag.label} />
					{/each}
				</span>
			{/if}
		</span>
	</li>
{/snippet}

{#if grouped}
	<div class="gyears" data-testid="{testIdPrefix}-list">
		{#if topSections?.length}
			{#each topSections as sec (sec.id)}
				{#if sec.rows.length > 0 || sec.showIfEmpty}
					<section class="gyear gyear--top" data-testid="{testIdPrefix}-{sec.id}-section">
						<div class="gyear__head">
							<h2 class="gyear__title">{sec.title}</h2>
							<span class="gyear__count" data-testid="{testIdPrefix}-{sec.id}-count">
								{sec.rows.length}
							</span>
						</div>
						{#if sec.rows.length > 0}
							<ul class="gyear__items">
								{#each sec.rows as item (item.key)}{@render row(item)}{/each}
							</ul>
						{:else if sec.emptyText}
							<p class="gyear__empty" data-testid="{testIdPrefix}-{sec.id}-empty-message">
								{sec.emptyText}
							</p>
						{/if}
					</section>
				{/if}
			{/each}
		{:else if topRows?.length}
			<section class="gyear" data-testid="{testIdPrefix}-current-section">
				<div class="gyear__head">
					<h2 class="gyear__title">{topSectionTitle ?? 'Поточні'}</h2>
					<span class="gyear__count" data-testid="{testIdPrefix}-current-count">
						{topRows.length}
					</span>
				</div>
				<ul class="gyear__items">
					{#each topRows as item (item.key)}{@render row(item)}{/each}
				</ul>
			</section>
		{/if}

		{#each byYear as [year, items] (year)}
			<section class="gyear" data-testid="{testIdPrefix}-year-section-{year}">
				<div class="gyear__head">
					<h2 class="gyear__title">{year}</h2>
					<span class="gyear__count" data-testid="{testIdPrefix}-year-count-{year}">
						{items.length}
					</span>
				</div>
				<ul class="gyear__items">
					{#each items as item (item.key)}{@render row(item)}{/each}
				</ul>
			</section>
		{/each}
	</div>
{:else}
	<ul class="gyear__items gyear__items--flat" data-testid="{testIdPrefix}-list">
		{#if topSections?.length}
			{#each topSections as sec (sec.id)}
				{#each sec.rows as item (item.key)}{@render row(item)}{/each}
			{/each}
		{:else if topRows?.length}
			{#each topRows as item (item.key)}{@render row(item)}{/each}
		{/if}
		{#each rows as item (item.key)}{@render row(item)}{/each}
	</ul>
{/if}

<style>
	.gyears {
		display: flex;
		flex-direction: column;
		gap: 1.75rem;
		/* Запит контейнера, а не екрана: та сама сітка стоїть і на всю ширину
		   сторінки, і в колонці — вирішує місце, яке є, а не розмір вікна. */
		container-type: inline-size;
	}

	.gyear__head {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin-bottom: 0.6rem;
		padding-bottom: 0.4rem;
		border-bottom: 1px solid var(--border-main);
	}
	.gyear__title {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 800;
		color: var(--text-title);
	}
	.gyear__count {
		display: grid;
		place-items: center;
		min-width: 1.5rem;
		padding: 0 0.35rem;
		border-radius: var(--radius-full, 9999px);
		background: var(--bg-surface);
		border: var(--hairline-width) solid var(--border-main);
		color: var(--text-muted);
		font-size: 0.75rem;
		font-weight: 700;
	}
	.gyear__empty {
		margin: 0;
		padding: 0.85rem 1rem;
		border-radius: var(--radius-md, 8px);
		background: var(--bg-surface);
		border: var(--hairline-width) dashed var(--border-main);
		color: var(--text-muted);
		font-size: 0.88rem;
	}

	.gyear__items {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}
	.gyear__items--flat {
		container-type: inline-size;
	}

	.grow {
		position: relative;
		display: grid;
		grid-template-columns: auto 1fr auto auto;
		align-items: center;
		gap: 0.5rem 0.75rem;
		padding: 0.4rem 0.5rem;
		border-radius: var(--radius-md, 12px);
		border: var(--hairline-width) solid transparent;
		/*
		 * Фон є ЗАВЖДИ, тільки напівпрозорий. Доти рядок був прозорий, і межі в
		 * нього не було видно, доки не наведеш курсор: перелік читався як
		 * суцільний текст, а не як набір рядків. Повний фон під курсором лишається
		 * — він і показує, на чому саме курсор.
		 */
		background: color-mix(in srgb, var(--bg-surface), transparent 50%);
		transition:
			background var(--transition-base),
			border-color var(--transition-base);
		cursor: pointer;
	}
	.grow:hover {
		background: var(--bg-surface);
		border-color: var(--border-main);
	}
	.grow:hover .grow__title { color: var(--accent-primary); }

	/* Тільки в основній темній темі («Темна») бордер з'являється жовтим кольором */
	:global(html[data-theme='dark']) .grow:hover,
	:global(html.dark-theme) .grow:hover {
		border-color: var(--palette-accent-yellow);
	}
	@media (prefers-color-scheme: dark) {
		:global(html:not([data-theme])) .grow:hover {
			border-color: var(--palette-accent-yellow);
		}
	}

	.grow__dot { width: 7px; height: 7px; border-radius: 50%; background: var(--accent-primary); opacity: 0.55; }
	.grow__year { min-width: 3.2rem; color: var(--text-muted); font-size: 0.82rem; font-weight: 700; font-variant-numeric: tabular-nums; }
	.grow__main { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; min-width: 0; }
	.grow__link { color: inherit; text-decoration: none; min-width: 0; }
	.grow__link::before { content: ''; position: absolute; inset: 0; border-radius: inherit; z-index: 1; }
	.grow__title { font-weight: 600; color: var(--text-title); }
	.grow__badge {
		display: inline-flex;
		align-items: center;
		padding: 0.1rem 0.45rem;
		border-radius: var(--radius-full, 9999px);
		background: color-mix(in srgb, var(--accent-text, #8cb4ff), transparent 88%);
		border: var(--hairline-width) solid color-mix(in srgb, var(--accent-text, #8cb4ff), transparent 55%);
		color: var(--accent-text, #8cb4ff);
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.02em;
		line-height: 1.25;
		text-transform: lowercase;
		white-space: nowrap;
		align-self: center;
	}
	.grow__subtitle { font-size: 0.82rem; color: var(--text-muted); }
	.grow__lineage-sub {
		font-size: 0.78rem;
		color: var(--accent-text, #8cb4ff);
		font-weight: 500;
	}

	.grow__cast {
		position: relative;
		z-index: 2;
		min-width: 0;
		/*
		 * Обрізання ПОТРІБНЕ, і це заміряно: колонка оголошена `auto`, але сітка
		 * стискає її, коли місця бракує, — у рядках груп вийшло 88 пікселів під
		 * 129 пікселів вмісту. Без обрізання обличчя лізли на плашки праворуч у
		 * 36 рядках із 36.
		 *
		 * Але ріже з ЗАПАСОМ: `overflow-clip-margin` лишає найближчі вісім
		 * пікселів, і саме в них збільшується кружечок під курсором. Доти тут
		 * стояв `hidden`, і в «Навчальних групах» він різав збільшене обличчя —
		 * тоді як у «Фестивалях» і репертуарі того самого не було, бо там рядок не
		 * лежить у колонці сітки.
		 *
		 * Підказка сюди не належить узагалі: вона у фіксованому шарі.
		 */
		overflow: clip;
		overflow-clip-margin: 8px;
	}

	.grow__marks {
		position: relative;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 0.3rem;
		justify-content: flex-end;
		/*
		 * ОСТАННЯ колонка явно, а не «яка дістанеться».
		 *
		 * Комірка складу малюється лише там, де є обличчя, тож у рядку без них
		 * плашки автоматично лягали в ТРЕТЮ колонку — і зупинялися на 12 px
		 * лівіше, бо проміжок до порожньої четвертої нікуди не дівається.
		 * Розбір і замір — у коментарі біля самої комірки складу.
		 *
		 * `-2 / -1` замість `4`: рахунок від кінця не доведеться правити, якщо
		 * колонок колись стане більше.
		 */
		grid-column: -2 / -1;
	}
	.grow__flags { display: inline-flex; align-items: center; gap: 0.25rem; flex-shrink: 0; }
	.grow__years { color: var(--text-muted); font-size: 0.75rem; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }

	/*
	 * Вузько — обличчя й плашки на власні поверхи.
	 *
	 * Чотири колонки в 360 пікселів дають назву в два символи на рядок. Перша
	 * колонка (рік або крапка) лишається на місці: без неї рядки втрачають ліву
	 * лінію, за якою око йде списком.
	 */
	@container (max-width: 640px) {
		.grow {
			grid-template-columns: auto 1fr;
		}
		.grow__cast,
		.grow__marks {
			grid-column: 2;
			justify-content: flex-start;
		}
		.grow__marks {
			flex-wrap: wrap;
		}
	}
</style>
