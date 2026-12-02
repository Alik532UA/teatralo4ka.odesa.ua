<script lang="ts">
	import { t, locale } from 'svelte-i18n';
	import {
		Users,
		Calendar,
		Theater,
		CalendarRange,
		List,
		LayoutGrid
	} from '@lucide/svelte';
	import { localizedPath } from '#lib/i18n/routing';
	import {
		FESTIVALS,
		type Festival,
		festivalPath,
		latestYear,
		matchesFestivalQuery,
		showsCountryName
	} from '#lib/data/festivals';
	import GalaxyAddCard from '#lib/components/galaxy/GalaxyAddCard.svelte';
	import CountryFlag from '#lib/components/icons/CountryFlag.svelte';
	import GraduateAvatarRow from '#lib/components/GraduateAvatarRow.svelte';
	import { type ViewOption } from '#lib/components/adults/MasterViewToggle.svelte';
	import GalaxyRows from '#lib/components/galaxy/GalaxyRows.svelte';
	import GraduateCardOnPage from '#lib/components/GraduateCardOnPage.svelte';
	import type { GalaxyRow } from '#lib/components/galaxy/galaxyRow';
	import { festivalRow } from '#lib/components/galaxy/festivalRow';
	import { createGalaxyView } from '#lib/services/galaxyViewMode.svelte';
	import GalaxyBreadcrumb from '#lib/components/galaxy/GalaxyBreadcrumb.svelte';
	import GalaxyRegistryHeader from '#lib/components/galaxy/GalaxyRegistryHeader.svelte';

	const isEn = $derived($locale === 'en');
	const currentLang = $derived<'uk' | 'en'>(isEn ? 'en' : 'uk');

	/**
	 * Найновіші згори — так само, як у переліку груп: людина шукає свою поїздку,
	 * а не найдавнішу.
	 */
	/**
	 * Пошук — той самий, що в групах і виставах, і в тому самому місці.
	 *
	 * Доти його тут не було зовсім, тож на трьох сусідніх сторінках розділу поле
	 * стояло в трьох різних станах: у виставах окремим рядком, у групах усередині
	 * шапки, тут ніде. Правило збігу живе в `matchesFestivalQuery` — там, де дані.
	 */
	let query = $state('');

	type FestivalFormatFilter = 'all' | 'online' | 'offline';
	let formatFilter = $state<FestivalFormatFilter>('all');

	const isOnlineFestival = (f: Festival) => f.note === 'online' || f.note?.toLowerCase() === 'online';

	/* Фільтрація за форматом (всі, онлайн, офлайн) */
	const formatFiltered = $derived.by(() => {
		if (formatFilter === 'online') return FESTIVALS.filter(isOnlineFestival);
		if (formatFilter === 'offline') return FESTIVALS.filter((f) => !isOnlineFestival(f));
		return FESTIVALS;
	});

	/* Назву країни знає лише сторінка: у даних лежить код, а слово залежить від
	   мови інтерфейсу. Розбір — у докблоці `matchesFestivalQuery`. */
	const назваКраїни = (code: string) => $t(`galaxy.country.${code}`);
	const знайдені = $derived(
		formatFiltered.filter((f) => matchesFestivalQuery(f, query, назваКраїни))
	);

	/* Лічильники для кнопок фільтра при поточному пошуковому запиті */
	const пошукові = $derived(
		FESTIVALS.filter((f) => matchesFestivalQuery(f, query, назваКраїни))
	);
	const countAll = $derived(пошукові.length);
	const countOnline = $derived(пошукові.filter(isOnlineFestival).length);
	const countOffline = $derived(пошукові.filter((f) => !isOnlineFestival(f)).length);

	const FILTER_OPTIONS = $derived<
		ReadonlyArray<{ value: FestivalFormatFilter; labelKey: string; count: number }>
	>([
		{ value: 'all', labelKey: 'galaxy.festivalsFilterAll', count: countAll },
		{ value: 'online', labelKey: 'galaxy.festivalsFilterOnline', count: countOnline },
		{ value: 'offline', labelKey: 'galaxy.festivalsFilterOffline', count: countOffline }
	]);

	/**
	 * Порядок: рік униз, а всередині року поїздки до країни-агресора — останні.
	 *
	 * Прохання автора стосувалося пари 2010-го: «Слов'янський вінок» мусить
	 * стояти перед «Брянцевським фестивалем», хоча за абеткою Б раніше за С. У
	 * тому ж рядку він попросив і прибрати з підпису слово «росія». Обидві
	 * половини — про одне: поїздка туди лишається в архіві (її не викреслюють),
	 * але не має ані назви країни в рядку, ані першого місця у своєму році.
	 *
	 * Ознака береться з того самого `FLAG_ONLY_COUNTRIES`, що вже вирішує долю
	 * назви, — інакше два правила про ту саму країну роз'їхалися б при
	 * наступній правці.
	 */
	const донизу = (f: { countries: string[] }) =>
		f.countries.some((c) => !showsCountryName(c)) ? 1 : 0;

	const ordered = $derived(
		[...знайдені].sort(
			(a, b) =>
				latestYear(b) - latestYear(a) ||
				донизу(a) - донизу(b) ||
				a.name.localeCompare(b.name, 'uk')
		)
	);

	/** «2012, 2013» — роки списком, бо на фестиваль їздять не раз. */
	const yearsOf = (years: number[]) => [...years].sort((x, y) => x - y).join(', ');

	/*
	 * Типовий режим — СПИСОК, на прохання автора.
	 *
	 * Хронологія тут групує по роках, і в цьому переліку групування майже нічого
	 * не групує: дванадцять фестивалів припадають на вісім різних років, тобто
	 * більшість заголовків року несе один рядок. Список показує ті самі рядки
	 * без порожніх заголовків між ними. Розбір того, чому типовий режим —
	 * параметр, а не стала, — у докблоці `services/galaxyViewMode`.
	 *
	 * Збережений вибір людини й далі переважає: параметр діє лише доти, доки
	 * вона не торкалася перемикача на цій сторінці.
	 */
	const view = createGalaxyView('galaxy_festivals_view', 'list');

	const VIEW_OPTIONS: ReadonlyArray<ViewOption> = $derived([
		{ value: 'timeline', label: $t('galaxy.viewModes.timeline'), icon: CalendarRange },
		{ value: 'list', label: $t('galaxy.viewModes.list'), icon: List },
		{ value: 'tiles', label: $t('galaxy.viewModes.tiles'), icon: LayoutGrid }
	]);

	/**
	 * Ті самі фестивалі у спільній формі рядка — для хронології та списку.
	 *
	 * Країни йдуть ДВІЧІ: назвою в підписі й прапором праворуч. Спершу в рядках
	 * були самі назви — з міркування, що три прапорці поспіль читаються як
	 * смужка кольорів. Але тоді сторінка показувала країни по-різному залежно
	 * від режиму: у плитці з прапором, у рядках без. Дві мови для того самого на
	 * одній сторінці збивають сильніше, ніж будь-яка з двох вад поодинці.
	 */
	const rows = $derived<GalaxyRow[]>(
		ordered.map((f) => festivalRow(f, { isEn, lang: currentLang, t: $t }))
	);
</script>

<svelte:head>
	<title>{$t('galaxy.festivalsTitle')} | {$t('hero.title')}</title>
</svelte:head>

<main class="festivals-page" data-testid="graduate-festivals-panel">
	<div class="container">
				<GalaxyBreadcrumb
			withTrail
			trailTestId="galaxy-festivals-from-link"
			forwardHref={localizedPath('/projects/galaxy-graduates/', currentLang)}
			forwardLabel={$t('galaxy.title')}
			forwardTestId="galaxy-festivals-galaxy-link"
		/>

		<GalaxyRegistryHeader
			title={$t('galaxy.festivalsTitle')}
			titleTestId="galaxy-festivals-title"
			count={ordered.length}
			searchValue={query}
			onSearch={(v) => (query = v)}
			found={знайдені.length}
			placeholderKey="galaxy.festivalsSearch"
			nothingKey="galaxy.festivalsSearchNothing"
			searchTestId="galaxy-festivals-search"
			viewMode={view.current}
			onView={view.set}
			viewOptions={VIEW_OPTIONS}
			viewTestId="galaxy-festivals-view"
		>
			{#snippet scope()}
				<div
					class="fest-filter-group"
					role="group"
					aria-label={$t('galaxy.festivalsFormatFilter', { default: 'Формат фестивалів' })}
					data-testid="galaxy-festivals-format-toolbar"
				>
					{#each FILTER_OPTIONS as opt (opt.value)}
						<button
							type="button"
							class="fest-filter-btn"
							class:fest-filter-btn--active={formatFilter === opt.value}
							aria-pressed={formatFilter === opt.value}
							onclick={() => (formatFilter = opt.value)}
							data-testid="galaxy-festivals-filter-{opt.value}-btn"
						>
							<span>{$t(opt.labelKey)}</span>
							<span class="fest-filter-count">{opt.count}</span>
						</button>
					{/each}
				</div>
			{/snippet}
		</GalaxyRegistryHeader>

		<!--
			Звернення СТОЇТЬ НАД переліком в обох режимах — як у виставах, і з тієї
			самої причини: плитки фестивалів розкладені по роках, тож картка
			всередині сітки належала б якомусь одному року.
		-->
		<GalaxyAddCard
			title={$t('galaxy.addFestival')}
			hint={$t('galaxy.addFestivalHint')}
			testIdPrefix="galaxy-festival-add"
			variant="row"
		/>

		{#if view.current !== 'tiles'}
			<!--
				Той самий `testIdPrefix`, що в плитки, — навмисно: `galaxy-festivals-list`
				означає «перелік фестивалів на цій сторінці», а не «перелік у вигляді
				плитки». Режим показується РІВНО один, тож збігу в межах сторінки не
				буває, а перевірки не мусять знати, який вигляд обрав читач.
			-->
			<GalaxyRows
				{rows}
				grouped={view.current === 'timeline'}
				testIdPrefix="galaxy-festivals"
				maxFaces={10}
			/>
		{:else}
		<ul class="festivals-grid" data-testid="galaxy-festivals-list">
			{#each ordered as festival (festival.slug)}
				<li>
					<a
						class="fest-card"
						href={localizedPath(festivalPath(festival.slug), currentLang)}
						data-testid="galaxy-festival-card-{festival.slug}"
					>
						<span class="fest-card__head">
							<span class="fest-card__name">
								{isEn && festival.nameEn ? festival.nameEn : festival.name}
							</span>
							{#if festival.note}
								<span class="fest-card__badge fest-card__badge--note" data-testid="galaxy-festival-badge-{festival.slug}">
									{festival.note}
								</span>
							{/if}
						</span>

						<!--
							Прапор стоїть біля СВОЄЇ назви, а не купкою попереду: при трьох
							країнах читач інакше мусить здогадуватися, котрий до котрої.
						-->
						<span class="fest-card__where">
							{#if festival.city}{festival.city},{/if}
							{#each festival.countries as code, i (code)}
								{#if i > 0}<span class="fest-card__sep" aria-hidden="true">·</span>{/if}
								<span class="fest-card__pair">
									<CountryFlag
										{code}
										title={showsCountryName(code) ? $t(`galaxy.country.${code}`) : undefined}
									/>
									{#if showsCountryName(code)}
										{$t(`galaxy.country.${code}`)}
									{/if}
								</span>
							{/each}
						</span>

						<span class="fest-card__meta">
							<span class="fest-card__badge">
								<Calendar size={13} aria-hidden="true" />
								{yearsOf(festival.years)}
							</span>
							<!--
								Значків «0» немає навмисно: склад і показ вносять поступово, і
								нуль повідомляв би не про фестиваль, а про стан наших даних.
							-->
							{#if festival.memberIds.length > 0}
								<span class="fest-card__badge">
									<Users size={13} aria-hidden="true" />
									{festival.memberIds.length}
								</span>
							{/if}
							{#if festival.playIds.length > 0}
								<span class="fest-card__badge">
									<Theater size={13} aria-hidden="true" />
									{festival.playIds.length}
								</span>
							{/if}
						</span>

						<!--
							Мініатюри учасників — той самий рядок, що в переліку груп.
							`linked={false}`: картка фестивалю сама вже посилання, а
							`<a>` в `<a>` валить сторінку (див. `GraduateAvatarRow`).
							Свій `testIdPrefix` зі слагом фестивалю — таких рядків на
							сторінці стільки ж, скільки фестивалів.
						-->
						<GraduateAvatarRow
							ids={festival.memberIds}
							linked={false}
							testIdPrefix="galaxy-festival-members-{festival.slug}"
							max={20}
							fitToWidth
						/>
					</a>
				</li>
			{/each}
		</ul>
		{/if}
	</div>
</main>

<!--
	Обличчя в рядках відкривають картку ТУТ, а не ведуть у галактику: інакше
	читач, який натиснув склад фестивалів, лишався б потім у галактиці й шукав цю
	сторінку заново. Чому саме так — у докблоці `GraduateCardOnPage`.
-->
<GraduateCardOnPage />

<style>
	.festivals-page {
		position: relative;
		min-height: 100dvh;
		padding: 2rem 1rem 5rem;
		color: var(--text-main, #f0f2f5);
	}

	.fest-filter-group {
		display: inline-flex;
		align-items: center;
		padding: 3px;
		background: var(--bg-card);
		border: var(--hairline-width) solid var(--border-main);
		border-radius: var(--radius-full, 9999px);
		box-shadow: var(--shadow-sm);
		gap: 2px;
		flex-wrap: wrap;
	}

	.fest-filter-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		padding: 0.35rem 0.85rem;
		border-radius: var(--radius-full, 9999px);
		border: none;
		background: transparent;
		color: var(--text-muted);
		font-size: 0.84rem;
		font-weight: 600;
		cursor: pointer;
		transition:
			background var(--transition-base),
			color var(--transition-base),
			box-shadow var(--transition-base);
		white-space: nowrap;
	}

	.fest-filter-btn:hover {
		color: var(--text-main);
	}

	.fest-filter-btn--active {
		background: var(--bg-surface);
		color: var(--text-title);
		box-shadow: var(--shadow-sm);
	}

	.fest-filter-count {
		display: inline-grid;
		place-items: center;
		min-width: 1.25rem;
		height: 1.25rem;
		padding: 0 0.35rem;
		border-radius: var(--radius-full, 9999px);
		background: color-mix(in srgb, var(--border-main), transparent 60%);
		font-size: 0.72rem;
		font-weight: 700;
		/*
		 * `--text-main`, а не `--text-muted`: у темній темі приглушений колір —
		 * насичена бірюза (#01b8ea), і на власному тлі плашки вона давала 3.36
		 * при потрібних 4.5. Число тут і так дрібне; приглушувати його ще й
		 * кольором означало б платити читаністю за відтінок.
		 */
		color: var(--text-main);
	}

	/*
	 * АКТИВНИЙ ФІЛЬТР НЕ ПЕРЕФАРБОВУЄ ЧИСЛО, і це не спрощення заради лінощів.
	 *
	 * Доти воно малювалося акцентом на акцентному тлі, і жодна пара не трималася
	 * в усіх шести темах: заміряно `galaxy-theme-colors` — світла 1.86, жовта
	 * 1.28, `dark-cyan` 3.68, темна 3.36 при потрібних 4.5. Кожна спроба
	 * підібрати відтінок лагодила одні теми й ламала інші, бо акцент у цьому
	 * проєкті — ТЛО кнопок, а не колір напису.
	 *
	 * Активність фільтра й так видно: сама кнопка міняє тло й рамку. Число ж —
	 * це число, і читатися воно мусить завжди.
	 */
	/*
	 * Колір ТЕКСТУ — `--accent-text`, а не `--accent-primary`, і це та сама
	 * помилка, яку проєкт уже виправляв у `.prose a`: `--accent-primary` тут —
	 * ТЛО акцентних кнопок, а не колір напису (докблок `themes/dark-blue.css`).
	 *
	 * Ціна заміряна `e2e/galaxy-theme-colors.spec.ts` на числі «34» поруч із
	 * фільтром: світла тема давала контраст 1.86, жовта 1.28, `dark-cyan` 4.42 —
	 * тобто напис було видно лише в темних синіх темах, а в решті він зливався з
	 * власним тлом.
	 */
	/* Складений добір: сам модифікатор має ту саму вагу, що й правило вище. */
	/* Перемикач до правого краю — там, де його шукають на сторінці майстра. */
	.festivals-grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
		gap: 1rem;
	}

	.fest-card {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		height: 100%;
		padding: 1.1rem 1.25rem;
		border-radius: var(--radius-xl, 20px);
		background: var(--bg-card);
		border: var(--hairline-width) solid var(--border-main);
		box-shadow: var(--shadow-sm);
		color: inherit;
		text-decoration: none;
		transition:
			transform var(--transition-base),
			border-color var(--transition-base),
			box-shadow var(--transition-base);
	}
	.fest-card:hover {
		transform: translateY(-3px);
		border-color: var(--accent-primary);
		box-shadow: var(--shadow-main);
	}
	.fest-card__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.fest-card__name {
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--text-title);
		line-height: 1.25;
	}
	.fest-card__pair {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}
	.fest-card__sep {
		opacity: 0.5;
	}
	.fest-card__where {
		font-size: 0.86rem;
		color: var(--text-muted);
		line-height: 1.4;
	}
	.fest-card__meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: auto;
		padding-top: 0.5rem;
	}
	.fest-card__badge {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0.15rem 0.5rem;
		border-radius: var(--radius-sm, 6px);
		background: var(--bg-surface);
		border: var(--hairline-width) solid var(--border-main);
		color: var(--text-muted);
		font-size: 0.78rem;
		font-weight: 600;
	}
	.fest-card__badge--note {
		border-radius: var(--radius-full, 9999px);
		background: color-mix(in srgb, var(--accent-text, #8cb4ff), transparent 88%);
		border-color: color-mix(in srgb, var(--accent-text, #8cb4ff), transparent 55%);
		color: var(--accent-text, #8cb4ff);
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: lowercase;
		padding: 0.08rem 0.45rem;
	}
</style>
