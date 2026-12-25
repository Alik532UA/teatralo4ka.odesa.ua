<script lang="ts">
	import { evenRows } from '#lib/utils/evenRows';
	import { t, locale } from 'svelte-i18n';
	import { staticAsset } from '#lib/utils/asset';
	import { localizedPath } from '#lib/i18n/routing';
		import {
		Users,
		Sparkles,
		GraduationCap,
		Calendar
	} from '@lucide/svelte';
	import type { PageData } from './$types';
	import { graduationCaption, type GraduateIndexEntry } from '#lib/data/graduates';
	import GraduateCard from '#lib/components/GraduateCard.svelte';
	import {
		closeGraduateModal,
		graduateFromPageState,
		openGraduateModal
	} from '#lib/services/graduateModal.svelte';
	import GroupPersonCard from '#lib/components/GroupPersonCard.svelte';
	import GroupLineageSection from '#lib/components/GroupLineageSection.svelte';
	import GroupRepertoire from '#lib/components/GroupRepertoire.svelte';
	import EditContactButton from '#lib/components/EditContactButton.svelte';
	import GroupPhotoBanner from '#lib/components/GroupPhotoBanner.svelte';
	import VerificationNoticeBanner from '#lib/components/VerificationNoticeBanner.svelte';
	import GalaxyBreadcrumb from '#lib/components/galaxy/GalaxyBreadcrumb.svelte';

	let { data }: { data: PageData } = $props();

	/*
	 * Вибір живе в СТАНІ СТОРІНКИ, а не в локальному `$state`: тоді відкрита
	 * картка має власну адресу, «назад» її закриває, а посилання можна
	 * скопіювати. Докладніше — у `$lib/services/graduateModal`.
	 */
	const selectedGraduate = $derived(graduateFromPageState());

	/**
	 * Склад групи щоразу в новому порядку — щоб ніхто не стояв першим завжди.
	 *
	 * Перемішування живе в `$effect`, а НЕ в тілі компонента, і це не стиль:
	 * сторінка потрапляє в prerender, тож на сервері порядок мусить лишитися
	 * тим самим, що й у готовому HTML. Перемішай його там — і гідратація
	 * побачить іншу розмітку, ніж прийшла з мережі. Ефект виконується вже в
	 * браузері, після гідратації, тому обидві сторони збігаються.
	 *
	 * Фішер—Йейтс, а не `sort(() => Math.random() - 0.5)`: другий дає нерівний
	 * розподіл (порівняння не транзитивне) і в частині рушіїв майже не рухає
	 * початок списку — тобто «випадковість», якої насправді немає.
	 */
	let shuffled = $state<GraduateIndexEntry[] | null>(null);

	$effect(() => {
		const source = data.members;
		const list = [...source];
		for (let i = list.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[list[i], list[j]] = [list[j], list[i]];
		}
		shuffled = list;
	});

	const members = $derived(shuffled ?? data.members);

	const isEn = $derived($locale === 'en');
	const currentLang = $derived<'uk' | 'en'>(isEn ? 'en' : 'uk');
	const groupTitle = $derived(isEn && data.group.nameEn ? data.group.nameEn : data.group.name);
	const graduationYearsStr = $derived(data.group.graduationYears.join(', '));

</script>

<main class="group-page" data-testid="graduate-group-panel">
	<div class="group-page__ambient" aria-hidden="true">
		<div class="ambient-glow ambient-glow--1"></div>
		<div class="ambient-glow ambient-glow--2"></div>
	</div>

	<div class="container">
		<!-- Хлібні крихти та навігація -->
				<GalaxyBreadcrumb
			withTrail
			trailTestId="group-from-link"
			backHref={localizedPath('/projects/galaxy-graduates/groups/', currentLang)}
			backLabel={$t('galaxy.backToGroups')}
			backTestId="group-back-link"
			forwardHref={localizedPath('/projects/galaxy-graduates/', currentLang)}
			forwardLabel={$t('galaxy.title')}
			forwardTestId="group-galaxy-link"
		/>

		<VerificationNoticeBanner status={data.group.verificationStatus} />

		<!-- Головна шапка групи -->
		<header class="group-header">
			<GroupPhotoBanner photos={data.group.photos ?? []} title={groupTitle} />

			<div class="group-header__badge-wrap">
				{#if data.group.abbr}
					<span class="group-abbr-badge" data-testid="group-abbr-badge">
						<span class="icon-wrap icon-wrap--gold"><Sparkles size={14} aria-hidden="true" /></span>
						{data.group.abbr}
					</span>
				{/if}
				<span class="group-years-badge" data-testid="group-years-badge">
					<Calendar size={14} aria-hidden="true" />
					{$t('galaxy.graduated')}: {graduationYearsStr}
				</span>

				<!--
					Кнопка правок стоїть у тому самому рядку, що й значки: сторінку
					групи наповнюють ті самі люди, чиї анкети сюди й зводяться, і
					писати про помилку їм тепер є звідки. Розкривається ВНИЗ — над
					шапкою екрана вже немає.
				-->
				<span class="group-header__edit">
					<EditContactButton
						testIdPrefix="group-page-contact"
						openTo="down"
						hasPhoto={(data.group.photos ?? []).length > 0}
					/>
				</span>
			</div>

			<h1 class="group-header__title" data-testid="group-title">
				{groupTitle}
			</h1>

			{#if isEn && data.group.name !== groupTitle}
				<p class="group-header__subtitle-uk">{data.group.name}</p>
			{/if}
		</header>

		<!--
			1. Секція: Склад групи (Ансамбль випускників)

			Хвиля пульсації йде НАСКРІЗЬ обома секціями: `index` рахується від
			початку сторінки, а не від початку секції. Доти в кожної секції був
			власний відлік, тож вони пульсували двома окремими хвилями — між
			ними читалася пауза.
		-->
		{#if data.members.length > 0}
			<section class="group-section" aria-labelledby="section-members-title">
				<div class="section-heading">
					<span class="icon-wrap icon-wrap--primary"><Users size={20} aria-hidden="true" /></span>
					<h2 id="section-members-title" class="section-heading__title">
						{$t('galaxy.groupEnsemble')}
					</h2>
					<span class="section-heading__count">{data.members.length}</span>
				</div>

				<div class="people-grid" {@attach evenRows} data-testid="group-members-list">
					<!--
						Випускник відкривається КАРТКОЮ тут, а не переходом у
						галактику: людина прийшла дивитися групу, і посилання
						забирало б її зі сторінки, з якої вона щойно почала. Картка
						дістає анкету сама, тож посилання для цього не потрібне.
					-->
					{#each members as member, idx (member.slug)}
						{@const photoSrc = member.hasPhoto ? staticAsset(`graduates/${member.slug}-192.webp`) : null}
						<GroupPersonCard
							name={member.name}
							photo={photoSrc}
							subtitle={graduationCaption(member, $t)}
							onclick={() => openGraduateModal(member)}
							splitName
							index={idx}
							testid="group-member-card-{member.slug}"
						/>
					{/each}
				</div>
			</section>
		{/if}

		<!--
			Родовід стоїть ПЕРЕД майстрами й репертуаром, бо відповідає на питання
			«що це за група» — те саме, з яким читач сюди прийшов. Порожніх
			заголовків не буває: секція з'являється лише коли зв'язок є хоч в один бік.
		-->
		{#if data.lineage.predecessors.length > 0 || data.lineage.successors.length > 0}
			<GroupLineageSection
				predecessors={data.lineage.predecessors}
				successors={data.lineage.successors}
				beforeKey={data.lineage.beforeKey}
				afterKey={data.lineage.afterKey}
			/>
		{/if}

		<!-- 2. Секція: майстер курсу й викладачі -->
		{#if data.masters.length > 0 || data.teachers.length > 0}
			<section class="group-section" aria-labelledby="section-faculty-title">
				<div class="section-heading">
					<span class="icon-wrap icon-wrap--primary"><GraduationCap size={20} aria-hidden="true" /></span>
					<h2 id="section-faculty-title" class="section-heading__title">
						{$t('galaxy.groupFaculty')}
					</h2>
				</div>

				<!--
					Майстри й викладачі в ОДНІЙ сітці, майстер перший. Ролі
					розрізняє підпис під іменем: у майстра це сама роль, у
					викладача — предмет.
				-->
				<div class="people-grid" {@attach evenRows}>
					{#each data.masters as master, idx (master.id)}
						{@const masterPhoto = 'photo' in master && master.photo ? staticAsset(master.photo) : null}
						<GroupPersonCard
							name={isEn ? master.displayNameEn : master.displayName}
							photo={masterPhoto}
							subtitle={$t('galaxy.groupMaster')}
							href={localizedPath(`/residents/adults/${master.slug}`, currentLang)}
							index={members.length + idx}
							testid="group-master-card"
						/>
					{/each}

					{#each data.teachers as teacher, idx (teacher.id)}
						<GroupPersonCard
							name={isEn ? teacher.displayNameEn : teacher.displayName}
							photo={teacher.photo ? staticAsset(teacher.photo) : null}
							subtitle={teacher.subject}
							href={localizedPath(`/residents/adults/${teacher.slug}`, currentLang)}
							index={members.length + data.masters.length + idx}
							testid="group-teacher-card-{teacher.slug}"
						/>
					{/each}
				</div>
			</section>
		{/if}

		<GroupRepertoire plays={data.plays} parts={data.parts} />
	</div>
</main>

<!-- Та сама картка, що й у галактиці. Анкету вона дістає сама, а кнопку
     «Заповнити анкету» й саму форму тримає всередині. -->
<GraduateCard
	showGalaxyLink
	graduate={selectedGraduate}
	onclose={closeGraduateModal}
/>

<style>
	.group-page {
		position: relative;
		min-height: 100dvh;
		padding: 2rem 1rem 5rem;
		color: var(--text-main, #f0f2f5);
		overflow: hidden;
	}

	.container {
		max-width: 1040px;
		margin: 0 auto;
		position: relative;
		z-index: 2;
	}

	/* Фонове світіння */
	.group-page__ambient {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 1;
		overflow: hidden;
	}

	.ambient-glow {
		position: absolute;
		border-radius: 50%;
		filter: blur(90px);
		opacity: 0.18;
	}

	.ambient-glow--1 {
		width: 450px;
		height: 450px;
		top: -50px;
		left: 10%;
		background: radial-gradient(circle, var(--accent-primary, #6366f1) 0%, transparent 70%);
	}

	.ambient-glow--2 {
		width: 500px;
		height: 500px;
		top: 200px;
		right: 5%;
		background: radial-gradient(circle, #ec4899 0%, transparent 70%);
	}

	/* Навігація */
	/*
	 * Крок назад веде до переліку груп, а не до галактики: саме звідти на цю
	 * сторінку й приходять. Галактика лишається — але як крок УПЕРЕД, окремою
	 * кнопкою праворуч.
	 */
	/* Складений добір: сам модифікатор має ту саму вагу, що й правило вище. */
	/* Шапка групи */
	.group-header {
		margin-bottom: 3.5rem;
		text-align: center;
	}

	.group-header__edit {
		display: inline-flex;
		margin-left: auto;
	}
	.group-header__badge-wrap {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.75rem;
		margin-bottom: 1.25rem;
		flex-wrap: wrap;
	}

	.group-abbr-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		padding: 0.35rem 0.85rem;
		border-radius: 9999px;
		background: linear-gradient(135deg, rgba(99, 102, 241, 0.25), rgba(168, 85, 247, 0.25));
		border: var(--hairline-width) solid rgba(168, 85, 247, 0.4);
		color: #e0e7ff;
		font-weight: 700;
		font-size: 0.9rem;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		box-shadow: 0 0 15px rgba(99, 102, 241, 0.25);
	}

	.icon-wrap {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.icon-wrap--gold {
		color: #facc15;
	}

	.icon-wrap--primary {
		color: var(--accent-primary, #6366f1);
	}

	.group-years-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.35rem 0.85rem;
		border-radius: 9999px;
		background: light-dark(rgb(0 0 0 / 0.04), rgba(255, 255, 255, 0.06));
		border: var(--hairline-width) solid light-dark(rgb(0 0 0 / 0.08), rgba(255, 255, 255, 0.12));
		color: var(--text-muted, #94a3b8);
		font-size: 0.85rem;
		font-weight: 500;
	}

	.group-header__title {
		font-size: clamp(2rem, 5vw, 3.25rem);
		font-weight: 800;
		line-height: 1.15;
		margin: 0 0 0.5rem;
		/* Пара значень у КОЖНОМУ стопі градієнта: у світлих темах напис на
		   світлому тлі був майже білим. Розбір — у докблоці банера перевірки. */
		background: linear-gradient(
			135deg,
			light-dark(#0f172a, #ffffff) 0%,
			light-dark(#334155, #cbd5e1) 50%,
			light-dark(#475569, #94a3b8) 100%
		);
		background-clip: text;
		-webkit-background-clip: text;
		-webkit-text-fill-color: transparent;
		letter-spacing: -0.02em;
	}

	.group-header__subtitle-uk {
		font-size: 1.15rem;
		color: var(--text-muted, #94a3b8);
		margin: 0;
	}

	/* Секції */
	.group-section {
		margin-bottom: 4rem;
	}

	.section-heading {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		margin-bottom: 1.75rem;
		border-bottom: 1px solid light-dark(rgb(0 0 0 / 0.08), rgba(255, 255, 255, 0.08));
		padding-bottom: 0.75rem;
	}

	.section-heading__title {
		font-size: 1.45rem;
		font-weight: 700;
		margin: 0;
		letter-spacing: -0.01em;
	}

	.section-heading__count {
		margin-left: auto;
		padding: 0.15rem 0.6rem;
		border-radius: 9999px;
		background: rgba(255, 255, 255, 0.08);
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-muted, #94a3b8);
	}

	/* Одна сітка на майстрів і на випускників — картка тепер спільна. */
	.people-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
		gap: 1.25rem;
	}

	/*
	 * Правил під ОДНУ тему тут більше немає — світле й темне значення стоять
	 * парою в самій властивості.
	 *
	 * Причина: тем шість, і дві ЖОВТІ теми світлі, але селектором `.light-theme`
	 * не накривалися, тобто отримували оформлення для темного тла. Колір тексту
	 * сторінки й підпису років при цьому й так приходить токенами
	 * (`--text-main`, `--text-muted`), які кожна тема оголошує сама, тож ці два
	 * перекриття були зайві навіть у світлій темі.
	 *
	 * Розбір і замір — у докблоці `VerificationNoticeBanner`, з якого почалася
	 * ця правка.
	 */

	@media (max-width: 640px) {
		.group-page {
			padding: 1.5rem 1rem 3.5rem;
		}

		.group-header {
			margin-bottom: 2.5rem;
		}

		.group-section {
			margin-bottom: 2.5rem;
		}

		/*
		 * По дві картки в ряд, а не по одній.
		 *
		 * `auto-fill` із мінімумом у 220px другої колонки не пускав: дві такі
		 * просять 440px плюс проміжок, а на телефоні сітці дістається 343
		 * (заміряно на 375px). Через це шість випускників займали шість екранів.
		 * Тут ширину задає не мінімум, а саме число колонок — рівно два, і
		 * третій не з'явиться на планшеті.
		 */
		.people-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.75rem;
		}
	}
</style>
