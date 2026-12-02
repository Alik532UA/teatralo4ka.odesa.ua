<script lang="ts">
	import { t } from 'svelte-i18n';
	import { Users } from '@lucide/svelte';
	import GroupPersonCard from '#lib/components/GroupPersonCard.svelte';
	import { DIRECT_GRADUATES, LINKED_GRADUATES, getGraduationYears, graduatePhoto } from '#lib/data/graduates';
	import { createNameMatcher } from '#lib/utils/participantMatch';
	import { MASTERS, masterProfilePath } from '#lib/data/masters';
	import { locale } from 'svelte-i18n';
	import { openGraduateModal } from '#lib/services/graduateModal.svelte';
	import type { CastMember } from '#lib/data/playCast';
	import { byBilling, roleInItem, rolesLine } from '#lib/data/castRoles';
	import type { CastRole } from '#lib/data/castRoles';
	import type { GraduateIndexEntry } from '#lib/data/graduates';
	import type { MasterIndexEntry } from '#lib/data/masters';
	import type { PlayProgrammeItem } from '#lib/data/plays';

	/**
	 * «Хто грав» — і все, що про людей цього показу відомо.
	 *
	 * ## Чому окремий компонент
	 *
	 * Сторінка вистави вже мала стелю 430 SLOC, а сюди прийшли фільтри з власним
	 * станом, два переліки з паперу школи й розкладка по номерах програми. Це
	 * один блок з однією відповідальністю — «люди цього показу», — і він
	 * виноситься цілим.
	 *
	 * ## Чому фільтр, а не заголовки над гуртами
	 *
	 * Спершу склад був розкладений по номерах програми заголовками. Але номер
	 * названо не всім: у вечорі з дев'яти уривків у нас буває один-два з іменами.
	 * Тоді сторінка показувала один підпис і одну картку, а решти складу — з
	 * паперу школи — не показувала взагалі: вона лежала нижче, під нагородами,
	 * дрібним текстом.
	 *
	 * Фільтр вирішує обидві задачі одним прийомом: спершу видно ВЕСЬ склад, і
	 * далі, поки уривки визначаються, кнопки дають звузити до одного. Кнопка
	 * номера, у якому ще нікого не назвали, лишається видимою й неактивною — так
	 * видно і сам уривок, і те, що про нього ще не сказали.
	 *
	 * ## Два переліки з паперу
	 *
	 * `participants` — склад показу з реєстру школи, `extraParticipants` — ті,
	 * кого в джерелі позначено знаком «+», тобто прийшли додатково. Вони тут, а
	 * не під нагородами, бо це ті самі люди показу — просто без анкет, тож
	 * картки на них немає. Пояснення знака «+» — у докблоці
	 * `Play.extraParticipants`.
	 *
	 * ## Третє джерело: працівник школи з РОЛЛЮ
	 *
	 * `staff` — ті, хто в показі грав, а не вчив. Вони йдуть у той самий перелік
	 * «Хто грав», що й випускники, і в тому самому порядку афіші; від паперового
	 * складу відрізняються рівно тим, що роль у них названа. Чому це окреме поле,
	 * а не `masters` і не `participants` — у докблоці `Play.staff`.
	 */
	interface Props {
		cast: readonly CastMember[];
		staff?: readonly StaffMember[];
		programme?: readonly PlayProgrammeItem[];
		participants?: readonly string[];
		extraParticipants?: readonly string[];
	}

	let { cast, staff, programme, participants, extraParticipants }: Props = $props();

	/**
	 * Працівник школи, який у цьому показі ГРАВ, — уже розгорнутий завантажувачем.
	 *
	 * Роль тут обов'язкова: без неї людина належить не сюди, а в `masters`
	 * («хто вчив») або в паперовий склад.
	 *
	 * Оголошення стоїть НИЖЧЕ за `Props`, які його вживають, і це не недогляд:
	 * інтерфейси в TypeScript підіймаються, а великий докблок вище описує сам
	 * компонент — вклинившись між ним і `Props`, цей опис прочитався б як опис
	 * компонента.
	 */
	interface StaffMember {
		master: MasterIndexEntry;
		roles: readonly CastRole[];
	}

	/**
	 * Одна картка «Хто грав» — незалежно від того, звідки прийшла людина.
	 *
	 * Два джерела й один перелік: випускник приходить зі зрізу анкет, працівник
	 * школи — з афіші показу. Спільне рівно те, що читає розкладка: ключ, ролі по
	 * номерах, перелік номерів і чим підписати картку. Тому злиття робиться ОДИН
	 * раз тут, а не в кожному з чотирьох місць, які раніше дивилися просто в
	 * `cast`: фільтр, лічильник у заголовку, лічильники номерів і сама сітка.
	 * Інакше нова людина з'явилася б у сітці й не з'явилася б у числі над нею.
	 */
	interface Особа {
		key: string;
		items: string[];
		roles?: readonly CastRole[];
		graduate?: GraduateIndexEntry;
		master?: MasterIndexEntry;
		/** Роль вечора — коли по номерах її не розкладено. Лише у випускників. */
		role?: string;
		fromRegistry?: boolean;
	}

	const усі = $derived<Особа[]>([
		...cast.map((entry) => ({
			key: entry.graduate.id,
			items: entry.items ?? [],
			roles: entry.roles,
			graduate: entry.graduate,
			role: entry.role,
			fromRegistry: entry.fromRegistry
		})),
		...(staff ?? []).map((entry) => ({
			key: entry.master.id,
			items: entry.roles.map((r) => r.item),
			roles: entry.roles,
			master: entry.master
		}))
	]);

	/** Ключ кнопки «уривок не названо». Номера з таким ключем не буває. */
	const БЕЗ_НОМЕРА = '—';

	/** Обраний номер програми. `null` — показувати весь склад. */
	let обраний = $state<string | null>(null);

	const номери = $derived(
		(programme ?? []).map((item) => ({
			item,
			count: усі.filter((особа) => особа.items.includes(item.id)).length
		}))
	);

	/** Чи є сенс у фільтрі: номери мусять бути, і хоч в одного — люди. */
	const єФільтр = $derived(номери.some((н) => н.count > 0));

	/**
	 * Ті, хто назвав вечір, а не уривок, — окремою кнопкою.
	 *
	 * Сюди ж падає той, чий номер із програми зник (перейменували ключ):
	 * загубити людину гірше, ніж показати її без уривка.
	 */
	const безНомера = $derived.by(() => {
		const відомі = new Set((programme ?? []).map((item) => item.id));
		return усі.filter((особа) => !особа.items.some((i) => відомі.has(i)));
	});

	/**
	 * Паперовий склад — теж КАРТКАМИ, а не текстовим переліком.
	 *
	 * Доти це був дрібний список під нагородами: сім імен, серед них ті, у кого
	 * на сайті є анкета й обличчя. Ім'я звіряється з реєстром тим самим
	 * `createNameMatcher`, що вже зіставляє склад у репертуарі майстра.
	 *
	 * Кого не знайшли — картка без обличчя й без переходу: ім'я в школи є, анкети
	 * немає, і вести нікуди. Саме тому `GroupPersonCard` без `href` і `onclick`
	 * малює не кнопку, а простий блок.
	 */
	const знайти = createNameMatcher(LINKED_GRADUATES);

	/**
	 * Другий матчер — по ПРАЦІВНИКАХ.
	 *
	 * У складах показів п'ять імен належать не випускникам, а працівникам школи
	 * («Олег Шевчук», «Володимир Романко»). Без цього матчера вони лишалися б
	 * картками без переходу, хоч власна сторінка в них є. Той самий прийом уже
	 * стоїть у `MasterProductionCard`.
	 */
	const знайтиПрацівника = createNameMatcher(
		MASTERS.map((m) => ({ ...m, name: m.displayName ?? m.fullName ?? '' }))
	);

	/**
	 * Хто просив не показувати себе — того в паперовому складі немає.
	 *
	 * Рівень `direct` уже викинутий із `LINKED_GRADUATES`, тож звичайний матчер
	 * його не знаходить — і показ намалював би людину карткою БЕЗ переходу, як
	 * сторонню. Тобто невидимість дала б протилежний результат: замість зникнути
	 * людина перестала б бути посиланням, лишившись на видноті.
	 */
	const знайтиПриховану = createNameMatcher(DIRECT_GRADUATES);

	const lang = $derived<'uk' | 'en'>($locale === 'en' ? 'en' : 'uk');

	/**
	 * Хто ВЖЕ показаний карткою вище — той із паперового переліку зникає.
	 *
	 * Інакше після хвилі 1 (52 рядки зі списків школи переїхали в анкети) та сама
	 * людина стояла б двічі: раз у складі й раз у папері. Перевіряється щоразу
	 * заново, а не на збірці, — тож із кожною новою анкетою папір коротшає сам.
	 */
	const уКартках = $derived(new Set(усі.map((особа) => особа.graduate?.id ?? особа.master?.id)));

	function паперові(імена: readonly string[] | undefined) {
		return (імена ?? [])
			.filter((raw) => !знайтиПриховану(raw))
			.map((raw) => ({ raw, graduate: знайти(raw), master: знайтиПрацівника(raw) }))
			.filter(({ graduate, master }) => !уКартках.has(graduate?.id ?? master?.id));
	}

	/** Той самий підпис, що в решти карток сторінки: «випуск 2012». */
	function підписРоку(grad: Pick<GraduateIndexEntry, 'graduationYear' | 'graduationYears'>): string | null {
		const years = getGraduationYears(grad);
		return years.length > 0 ? `${$t('galaxy.graduationShort', { default: 'випуск' })} ${years.join(', ')}` : null;
	}

	/**
	 * Роль під ім'ям — ТА, що стосується обраного уривка.
	 *
	 * Роль живе в уривку, а не у вечорі: Даніїл Примачов 2013 року — Креонт,
	 * Поет, Мокій і Микола в чотирьох різних номерах, і «перша названа» роль
	 * підписувала б Креонтом усі чотири. Тому з увімкненим уривком — роль у
	 * ньому, а якщо її там не названо («Актори — усі» в «Сонетах»), рік випуску,
	 * як у решти карток без ролі. Без фільтра — усі ролі вечора разом, а коли їх
	 * по уривках не розкладено, та єдина, що записана. Самі правила — у
	 * `castRoles.ts`, де їх тримає тест.
	 */
	function підпис(особа: Особа): string | null {
		/*
		 * Запас — те, чим підписати картку, коли ролі немає. У випускника це рік
		 * випуску, у працівника школи — предмети: саме так його підписує і
		 * паперовий склад, і решта сторінок сайту.
		 */
		const запас = особа.graduate
			? підписРоку(особа.graduate)
			: (особа.master?.subjects?.join(', ') ?? null);
		if (обраний !== null && обраний !== БЕЗ_НОМЕРА) return roleInItem(особа.roles, обраний) ?? запас;
		return rolesLine(особа.roles, (programme ?? []).map((item) => item.id)) ?? особа.role ?? запас;
	}

	const склад = $derived(паперові(participants));
	const додатково = $derived(паперові(extraParticipants));

	/** Чи є в складі хоч один рядок зі списків школи — від цього залежить напис. */
	const зіСписків = $derived(cast.some((entry) => entry.fromRegistry));

	/*
	 * Під фільтром номера — порядок АФІШІ (`item.roles`), без фільтра — абетка:
	 * у вечора спільного порядку немає, а в номера є. Пояснення в `byBilling`.
	 */
	const видимі = $derived.by(() => {
		if (обраний === null) return [...усі];
		if (обраний === БЕЗ_НОМЕРА) return безНомера;
		// Локальна константа: у вкладеній стрілці TypeScript не бачить перевірки на null вище.
		const id = обраний;
		const номер = (programme ?? []).find((item) => item.id === id);
		return byBilling(усі.filter((особа) => особа.items.includes(id)), id, номер?.roles);
	});
</script>

<section class="play-section" aria-labelledby="play-cast-title">
	<div class="play-heading">
		<span class="play-heading__icon"><Users size={20} aria-hidden="true" /></span>
		<h2 id="play-cast-title" class="play-heading__title">{$t('galaxy.playCast')}</h2>
		<span class="play-heading__count">{усі.length}</span>
	</div>

	{#if усі.length > 0}
		{#if єФільтр}
			<div class="filters" role="group" aria-label={$t('galaxy.playProgrammeFilter')}>
				<button
					type="button"
					class="filters__btn"
					class:filters__btn--on={обраний === null}
					aria-pressed={обраний === null}
					onclick={() => (обраний = null)}
					data-testid="play-programme-filter-btn-all"
				>
					{$t('galaxy.playProgrammeAll')}
					<span class="filters__count">{усі.length}</span>
				</button>
				{#each номери as { item, count } (item.id)}
					<button
						type="button"
						class="filters__btn"
						class:filters__btn--on={обраний === item.id}
						class:filters__btn--guess={item.fromProfile}
						aria-pressed={обраний === item.id}
						disabled={count === 0}
						onclick={() => (обраний = item.id)}
						data-testid="play-programme-filter-btn-{item.id}"
					>
						{item.title}
						<span class="filters__count">{count}</span>
					</button>
				{/each}
				{#if безНомера.length > 0}
					<button
						type="button"
						class="filters__btn"
						class:filters__btn--on={обраний === БЕЗ_НОМЕРА}
						aria-pressed={обраний === БЕЗ_НОМЕРА}
						onclick={() => (обраний = БЕЗ_НОМЕРА)}
						data-testid="play-programme-filter-btn-other"
					>
						{$t('galaxy.playCastNoItem')}
						<span class="filters__count">{безНомера.length}</span>
					</button>
				{/if}
			</div>
		{/if}

		<ul class="people-grid" data-testid="play-cast-list">
			{#each видимі as особа, index (особа.key)}
				<li>
					<!--
						Картка ВИПУСКНИКА відкривається НА ЦІЙ сторінці, а не веде в
						галактику: закривши її, читач лишається на виставі. Працівник школи
						модалки не має, тож його картка — звичайне посилання на його
						сторінку, як і в паперовому складі нижче.
					-->
					<GroupPersonCard
						name={особа.graduate?.name ?? особа.master?.displayName ?? особа.key}
						photo={особа.graduate
							? (особа.graduate.hasPhoto ? graduatePhoto(особа.graduate.slug, 192) : null)
							: (особа.master?.photo ?? null)}
						subtitle={підпис(особа)}
						href={особа.master ? masterProfilePath(особа.master.slug, lang) : undefined}
						onclick={особа.graduate
							? () => openGraduateModal(особа.graduate!)
							: undefined}
						{index}
						splitName
						testid="play-cast-{особа.graduate?.slug ?? особа.master?.slug ?? особа.key}"
					/>
				</li>
			{/each}
		</ul>
		<!--
			Напис мусить бути правдою про ОБИДВА джерела. Доти він казав «тут ті,
			хто САМ назвав цю виставу своєю» — і після того, як 52 рядки переїхали
			зі списків школи в анкети, це стало напівправдою.
		-->
		<p class="play-note" data-testid="play-cast-note-text">
			{$t('galaxy.playCastNote')}{#if зіСписків}
				&nbsp;{$t('galaxy.playCastNoteSchool')}{/if}
		</p>
	{:else}
		<p class="play-note" data-testid="play-cast-empty-text">{$t('galaxy.playCastEmpty')}</p>
	{/if}

	{#snippet паперовийПерелік(
		люди: {
			raw: string;
			graduate: ReturnType<typeof знайти>;
			master: ReturnType<typeof знайтиПрацівника>;
		}[],
		підпис: string,
		testid: string,
		зсув: number
	)}
		<p class="paper__title">{підпис}</p>
		<ul class="people-grid" data-testid={testid}>
			{#each люди as { raw, graduate, master }, i (raw)}
				<li>
					<GroupPersonCard
						name={graduate?.name ?? master?.displayName ?? raw}
						photo={graduate?.hasPhoto
							? graduatePhoto(graduate.slug, 192)
							: (master?.photo ?? null)}
						subtitle={graduate
							? підписРоку(graduate)
							: (master?.subjects?.join(', ') ?? null)}
						href={master && !graduate ? masterProfilePath(master.slug, lang) : undefined}
						onclick={graduate ? () => openGraduateModal(graduate) : undefined}
						index={зсув + i}
						splitName
						testid="{testid}-{graduate?.slug ?? master?.slug ?? i}"
					/>
				</li>
			{/each}
		</ul>
	{/snippet}

	{#if склад.length > 0}
		{@render паперовийПерелік(склад, $t('galaxy.playLineup'), 'play-participants-list', усі.length)}
	{/if}

	{#if додатково.length > 0}
		{@render паперовийПерелік(
			додатково,
			$t('galaxy.playParticipants'),
			'play-extra-participants-list',
			усі.length + склад.length
		)}
	{/if}
</section>

<style>
	/*
	 * Стилі секції — КОПІЯ правил зі сторінки вистави, звідки блок переїхав.
	 *
	 * Svelte скоупить стилі по компоненту: правила, що лишилися в `+page.svelte`,
	 * до цієї розмітки не застосуються, і блок мовчки втратив би вигляд — саме
	 * та помилка, яку ловить гейт `component-styles`. Зробити їх глобальними теж
	 * не варіант: `.play-note`, `.people-grid` — імена надто загальні, щоб
	 * пускати їх на весь сайт.
	 *
	 * Тому копія, а не посилання. Значення мусять збігатися з сусідніми
	 * секціями сторінки (майстри, нагороди, репертуар): різниця в заголовку
	 * читалася б як помилка верстки.
	 */
	.play-section {
		margin: 0 0 2.5rem;
	}

	.play-heading {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		margin: 0 0 1.1rem;
	}

	.play-heading__title {
		margin: 0;
		font-size: clamp(1.2rem, 2.4vw, 1.5rem);
		font-weight: 800;
		color: var(--text-title);
	}

	.play-heading__count {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 1.6rem;
		height: 1.6rem;
		padding: 0 0.4rem;
		border-radius: 999px;
		background: var(--bg-surface);
		color: var(--text-muted);
		font-size: 0.82rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.play-heading__icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.2rem;
		height: 2.2rem;
		border-radius: 0.7rem;
		background: rgb(90 140 255 / 0.16);
		color: #7fb0ff;
	}

	.play-note {
		margin: 0.9rem 0 0;
		color: var(--text-muted);
		font-size: 0.9rem;
		line-height: 1.6;
	}

	/*
	 * `min(220px, 100%)`, а не голі 220px: гола довжина в `minmax` — це ПІДЛОГА,
	 * і у вужчому контейнері колонка лишається тієї самої ширини й жене сторінку
	 * боком. Гейт `fluid-sizing` це міряє.
	 */
	.people-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
		gap: 0.9rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (max-width: 480px) {
		.people-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0 0 1rem;
	}

	.filters__btn {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		/* 24px — мінімум WCAG 2.2 AA; кнопок буває під десяток у рядок. */
		min-height: 28px;
		padding: 0.2rem 0.7rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 999px;
		background: var(--bg-card);
		color: var(--text-main);
		font: inherit;
		font-size: 0.82rem;
		cursor: pointer;
		transition:
			background var(--transition-fast),
			border-color var(--transition-fast),
			color var(--transition-fast);
	}

	.filters__btn:hover:not(:disabled),
	.filters__btn:focus-visible {
		border-color: var(--accent-primary);
		color: var(--text-title);
	}

	.filters__btn--on {
		background: var(--accent-primary);
		border-color: var(--accent-primary);
		color: var(--text-on-accent);
	}

	/*
	 * Номер, у якому ще нікого не назвали, лишається ВИДИМИМ і неактивним: так
	 * видно і сам уривок, і те, що про нього ще не сказали. Прибрати його —
	 * означало б приховати половину вечора.
	 */
	.filters__btn:disabled {
		opacity: 0.45;
		cursor: default;
	}

	/* Номер, відомий лише зі слів випускника, а не з переліку школи. */
	.filters__btn--guess {
		font-style: italic;
	}

	.filters__count {
		opacity: 0.7;
		font-variant-numeric: tabular-nums;
	}

	.paper__title {
		margin: 1rem 0 0.3rem;
		color: var(--text-muted);
		font-size: 0.85rem;
		font-weight: 500;
	}

</style>
