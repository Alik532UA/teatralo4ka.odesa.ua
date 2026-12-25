<script lang="ts">
	import { evenRows } from '#lib/utils/evenRows';
	import { t } from 'svelte-i18n';
	import { Users } from '@lucide/svelte';
	import GroupPersonCard from '#lib/components/GroupPersonCard.svelte';
	import PlayLineups, { type LineupCard } from '#lib/components/PlayLineups.svelte';
	import PlayProgrammeFilter from '#lib/components/PlayProgrammeFilter.svelte';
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
	 * ## Один перелік, скільки б джерел не було
 *
 * Анкети, список школи (`participants`), додаткові зі знаком «+»
 * (`extraParticipants`) і працівники, які грали, стоять разом під «Хто грав».
 * Окремий «Склад показу» нижче ділив людей за тим, звідки про них знає сайт, а
 * читачеві це байдуже: так було до 2026-12-25 на сотні сторінок. Звідки ім'я,
 * каже напис під переліком.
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
		participantRoles?: Readonly<Record<string, string>>;
		lineups?: readonly { title: string; members: readonly string[] }[];
	}

	let {
		cast,
		staff,
		programme,
		participants,
		extraParticipants,
		participantRoles,
		lineups
	}: Props = $props();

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
		name: string;
		/** Роль вечора — коли по номерах її не розкладено. */
		role?: string;
		fromRegistry?: boolean;
		/** Ім'я зі списку школи без анкети. */
		paper?: boolean;
		/** Зі знаком «+»: долучився поверх складу курсу. */
		extra?: boolean;
	}

	/*
	 * Ім'я зі списку звіряється з реєстром тим самим `createNameMatcher`, що й
	 * склад у репертуарі майстра. Кого не знайшли — картка без обличчя й без
	 * переходу. Другий матчер — по ПРАЦІВНИКАХ: кілька імен у складах належать
	 * не випускникам.
	 */
	const знайти = createNameMatcher(LINKED_GRADUATES);
	const знайтиПрацівника = createNameMatcher(
		MASTERS.map((m) => ({ ...m, name: m.displayName ?? m.fullName ?? '' }))
	);

	/**
	 * Хто просив не показувати себе — того в складі зі списку немає.
	 *
	 * Рівень `direct` уже викинутий із `LINKED_GRADUATES`, тож звичайний матчер
	 * його не знаходить — і показ намалював би людину карткою БЕЗ переходу, як
	 * сторонню. Тобто невидимість дала б протилежний результат: замість зникнути
	 * людина перестала б бути посиланням, лишившись на видноті.
	 */
	const знайтиПриховану = createNameMatcher(DIRECT_GRADUATES);

	const ключІмені = (raw: string) => знайти(raw)?.id ?? знайтиПрацівника(raw)?.id ?? raw;

	/**
	 * Увесь склад: анкети, працівники, а далі ті зі списків, кого ще немає вище.
	 * Перевіряється щоразу заново, тож із новою анкетою людина не двоїться.
	 */
	const усі = $derived.by(() => {
		const люди: Особа[] = [
			...cast.map((entry) => ({
				key: entry.graduate.id,
				name: entry.graduate.name,
				items: entry.items ?? [],
				roles: entry.roles,
				graduate: entry.graduate,
				role: entry.role,
				fromRegistry: entry.fromRegistry
			})),
			...(staff ?? []).map((entry) => ({
				key: entry.master.id,
				name: entry.master.displayName ?? entry.master.id,
				items: entry.roles.map((r) => r.item),
				roles: entry.roles,
				master: entry.master
			}))
		];
		const є = люди.map((особа) => особа.key);
		for (const [імена, extra] of [[participants, false], [extraParticipants, true]] as const) {
			for (const raw of імена ?? []) {
				const key = ключІмені(raw);
				if (є.includes(key) || знайтиПриховану(raw)) continue;
				є.push(key);
				const graduate = знайти(raw) ?? undefined;
				const master = graduate ? undefined : (знайтиПрацівника(raw) ?? undefined);
				люди.push({
					key,
					name: graduate?.name ?? master?.displayName ?? raw,
					items: [],
					graduate,
					master,
					role: participantRoles?.[raw],
					paper: true,
					extra
				});
			}
		}
		return люди.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
	});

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

	const lang = $derived<'uk' | 'en'>($locale === 'en' ? 'en' : 'uk');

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
		const роль = rolesLine(особа.roles, (programme ?? []).map((item) => item.id)) ?? особа.role;
		if (!особа.extra) return роль ?? запас;
		return [роль ?? запас, $t('galaxy.playExtraShort')].filter(Boolean).join(' · ');
	}

	/** Звідки взяті імена — від цього залежить напис під складом. */
	const зіСписків = $derived(усі.some((особа) => особа.paper || особа.fromRegistry));
	const лишеЗіСписків = $derived(усі.every((особа) => особа.paper));

	function карткаОсоби(особа: Особа): LineupCard {
		const { graduate, master } = особа;
		return {
			key: особа.key,
			name: особа.name,
			photo: graduate
				? (graduate.hasPhoto ? graduatePhoto(graduate.slug, 192) : null)
				: (master?.photo ?? null),
			subtitle: підпис(особа),
			href: master ? masterProfilePath(master.slug, lang) : undefined,
			onclick: graduate ? () => openGraduateModal(graduate) : undefined,
			testid: `play-cast-${graduate?.slug ?? master?.slug ?? особа.key}`
		};
	}

	/** Колонки складів. Прихована людина лишає порожнє місце, щоб пари ролей не зсунулися. */
	const колонки = $derived(
		(lineups ?? []).map(({ title, members }) => ({
			title,
			cards: members.map((raw) => {
				const особа = усі.find((o) => o.key === ключІмені(raw));
				return особа ? карткаОсоби(особа) : null;
			})
		}))
	);

	/** Кого немає в жодному складі — той грав в усіх і стоїть по центру. */
	const спільні = $derived.by(() => {
		const уСкладах = new Set(колонки.flatMap((к) => к.cards.map((card) => card?.testid)));
		return усі.map(карткаОсоби).filter((card) => !уСкладах.has(card.testid));
	});

	const разом = $derived(
		lineups?.length
			? колонки.reduce((n, к) => n + к.cards.filter(Boolean).length, спільні.length)
			: усі.length
	);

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
		<span class="play-heading__count">{разом}</span>
	</div>

	{#if lineups?.length}
		<PlayLineups lineups={колонки} shared={спільні} />
		{@render примітка()}
	{:else if усі.length > 0}
		{#if єФільтр}
			<PlayProgrammeFilter
				bind:selected={обраний}
				items={номери}
				total={усі.length}
				withoutItem={безНомера.length}
				noItemKey={БЕЗ_НОМЕРА}
			/>
		{/if}

		<ul class="people-grid" {@attach evenRows} data-testid="play-cast-list">
			{#each видимі as особа, index (особа.key)}
				<li>
					<!--
						Картка ВИПУСКНИКА відкривається НА ЦІЙ сторінці, а не веде в
						галактику. Працівник школи модалки не має, тож його картка —
						звичайне посилання; кого сайт не знає — простий блок.
					-->
					<GroupPersonCard {...карткаОсоби(особа)} {index} splitName />
				</li>
			{/each}
		</ul>
		{@render примітка()}
	{:else}
		<p class="play-note" data-testid="play-cast-empty-text">{$t('galaxy.playCastEmpty')}</p>
	{/if}

	<!--
		Напис мусить бути правдою про ОБИДВА джерела. Доти він казав «тут ті,
		хто САМ назвав цю виставу своєю» — і після того, як 52 рядки переїхали
		зі списків школи в анкети, це стало напівправдою.
	-->
	{#snippet примітка()}
		<p class="play-note" data-testid="play-cast-note-text">
			{#if лишеЗіСписків}
				{$t('galaxy.playCastNoteSchoolOnly')}
			{:else}
				{$t('galaxy.playCastNote')}{#if зіСписків}
					&nbsp;{$t('galaxy.playCastNoteSchool')}{/if}
			{/if}
		</p>
	{/snippet}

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

</style>
