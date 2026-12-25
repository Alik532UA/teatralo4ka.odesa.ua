<script lang="ts">
	import { evenRows } from '#lib/utils/evenRows';
	import { Expand, Shrink } from '@lucide/svelte';
	import { ACADEMIC_YEAR_IDS, type AcademicYearId } from '#lib/data/academicYears';
	import { yearRangeLabel } from '#lib/data/calendarText';
	import { calendarHref, type CalendarTab, type CalendarView } from '#lib/data/calendarView';
	import type { Locale } from '#lib/i18n/routing';
	import { fullscreen } from '#lib/services/fullscreen.svelte';
	import PosterExportMenu from '#lib/components/posters/PosterExportMenu.svelte';
	import CalendarThemePicker from '#lib/components/calendar/CalendarThemePicker.svelte';

	interface Props {
		view: CalendarView;
		locale: Locale;
		posterContainer: HTMLElement | null;
		exportId: string;
		onUpdate: (patch: Partial<CalendarView>) => void;
		onSelectYear: (event: MouseEvent, year: AcademicYearId) => void;
		onSelectTab: (event: MouseEvent, tab: CalendarTab) => void;
		onPrint: () => void;
	}

	let {
		view,
		locale,
		posterContainer,
		exportId,
		onUpdate,
		onSelectYear,
		onSelectTab,
		onPrint
	}: Props = $props();

	const isEn = $derived(locale === 'en');

	/*
	 * Кнопки «на весь екран» і «згорнути» — дві різні: натиснута зникає разом зі
	 * станом, і фокус падав би на початок сторінки. Передаємо його парі, але
	 * лише коли він справді загубився — не при першому показі сторінки.
	 */
	let fullscreenButton = $state<HTMLButtonElement | null>(null);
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
</script>

<div class="calendar-controls" data-testid="calendar-controls-toolbar">
	<!-- Палітра ЛІВОРУЧ від кнопки повного екрана, обидві НАД роками (прохання
	     автора 2026-09-26). Під ними — кнопка збереження/друку. У повному
	     екрані блок стоїть у правому верхньому куті, роки й експорт ховаються,
	     а палітра стає ПІД кнопкою «згорнути». -->
	<div class="calendar-controls__top">
		<div class="calendar-controls__row">
			<CalendarThemePicker
				{view}
				{locale}
				compact={fullscreen.active}
				onChange={onUpdate}
			/>
			{#if fullscreen.active}
				<button
					type="button"
					class="calendar-controls__btn"
					bind:this={fullscreenButton}
					onclick={() => fullscreen.toggle()}
					aria-label={isEn ? 'Exit fullscreen' : 'Згорнути'}
					title={isEn ? 'Exit fullscreen' : 'Згорнути'}
					data-testid="calendar-fullscreen-exit-btn"
				>
					<Shrink size={22} aria-hidden="true" />
				</button>
			{:else}
				<button
					type="button"
					class="calendar-controls__btn"
					bind:this={fullscreenButton}
					onclick={() => fullscreen.toggle()}
					aria-label={isEn ? 'Fullscreen' : 'На весь екран'}
					title={isEn ? 'Fullscreen' : 'На весь екран'}
					data-testid="calendar-fullscreen-btn"
				>
					<Expand size={22} aria-hidden="true" />
				</button>
			{/if}
		</div>

		<div class="calendar-controls__export">
			<PosterExportMenu
				{posterContainer}
				posterId={exportId}
				themeId={view.bg}
				{isEn}
				{onPrint}
			/>
		</div>
	</div>

	<!-- Список, а не посилання підряд: так читалка каже «4 пункти», а посилання
	     не стоїть «у реченні» з сусідами (`e2e/link-affordance.spec.ts`). -->
	<nav aria-label={isEn ? 'Academic year' : 'Навчальний рік'} data-testid="calendar-years-nav">
		<ul class="calendar-years" {@attach evenRows}>
			{#each ACADEMIC_YEAR_IDS as id (id)}
				<li>
					<a
						href={calendarHref({ ...view, year: id, tab: 'calendar' }, locale)}
						class="calendar-years__link"
						class:calendar-years__link--active={view.tab === 'calendar' && id === view.year}
						aria-current={view.tab === 'calendar' && id === view.year ? 'page' : undefined}
						onclick={(event) => onSelectYear(event, id)}
						data-testid="calendar-year-{id}-link"
					>
						{yearRangeLabel(id)}
					</a>
				</li>
			{/each}
			<li>
				<a
					href={calendarHref({ ...view, tab: 'tables' }, locale)}
					class="calendar-years__link"
					class:calendar-years__link--active={view.tab === 'tables'}
					aria-current={view.tab === 'tables' ? 'page' : undefined}
					onclick={(event) => onSelectTab(event, 'tables')}
					data-testid="calendar-tab-tables-link"
				>
					{isEn ? 'Tables' : 'Таблиці'}
				</a>
			</li>
			<li>
				<a
					href={calendarHref({ ...view, tab: 'tables-30' }, locale)}
					class="calendar-years__link"
					class:calendar-years__link--active={view.tab === 'tables-30'}
					aria-current={view.tab === 'tables-30' ? 'page' : undefined}
					onclick={(event) => onSelectTab(event, 'tables-30')}
					data-testid="calendar-tab-tables-30-link"
				>
					{isEn ? 'Tables 30' : 'Таблиці 30'}
				</a>
			</li>
		</ul>
	</nav>
</div>

<style>
	/*
	 * Праворуч від плаката — стовпчиком: палітра з повним екраном, збереження,
	 * нижче роки. `sticky`, бо плакат вищий за екран ноутбука, і без цього
	 * перемикач виїжджав угору, щойно догортали до весняних місяців.
	 */
	.calendar-controls {
		flex: 0 0 auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.75rem;
		position: sticky;
		top: calc(var(--header-height, 72px) + 1rem);
		z-index: calc(var(--z-footer) + 1);
	}

	.calendar-controls__top {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.75rem;
	}

	.calendar-controls__row {
		position: relative;
		z-index: 30;
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.calendar-controls__export {
		position: relative;
		z-index: 25;
	}

	.calendar-controls__btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card);
		color: var(--text-title);
		box-shadow: var(--shadow-main);
		cursor: pointer;
	}

	.calendar-controls__btn:hover {
		border-color: var(--accent-primary);
	}

	.calendar-years {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 4px;
		margin: 0;
		padding: 4px;
		list-style: none;
		background: var(--bg-card);
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 22px;
		box-shadow: var(--shadow-main);
	}

	.calendar-years li {
		flex-shrink: 0;
	}

	.calendar-years__link {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 36px;
		padding: 0.35rem 0.9rem;
		border-radius: var(--radius-full, 9999px);
		color: var(--text-muted);
		font-size: 0.9rem;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		transition:
			background var(--transition-fast),
			color var(--transition-fast);
	}

	.calendar-years__link:hover {
		color: var(--text-title);
		background: var(--bg-surface);
	}

	.calendar-years__link--active,
	.calendar-years__link--active:hover {
		background: var(--accent-primary);
		color: var(--text-on-accent);
	}

	/* На вузькому екрані праворуч місця немає — керування стає рядком над плакатом. */
	@media (max-width: 900px) {
		.calendar-controls {
			position: static;
			align-items: stretch;
			max-width: 100%;
			min-width: 0;
		}
		.calendar-controls__top {
			flex-direction: row;
			justify-content: flex-end;
			flex-wrap: wrap;
			gap: 0.5rem;
		}
		.calendar-controls__export {
			order: -1;
		}
		.calendar-controls__export :global(.export-menu) {
			left: 0;
			right: auto;
		}
		.calendar-controls__row {
			justify-content: flex-end;
		}
		.calendar-years {
			flex-direction: row;
			flex-wrap: wrap;
			gap: 0.35rem;
			border-radius: var(--radius-lg, 12px);
			max-width: 100%;
		}
	}

	/* У повному екрані — правий верхній кут: «згорнути», під нею палітра; роки й експорт ховаються. */
	:global(body.calendar-fullscreen) .calendar-controls {
		position: fixed;
		top: 1rem;
		right: clamp(1rem, 2vw, 1.5rem);
		z-index: 10000;
	}

	:global(body.calendar-fullscreen) .calendar-controls__export,
	:global(body.calendar-fullscreen) .calendar-controls nav {
		display: none !important;
	}

	:global(body.calendar-fullscreen) .calendar-controls__row {
		flex-direction: column-reverse;
	}

	@media print {
		.calendar-controls {
			display: none !important;
		}
	}
</style>
