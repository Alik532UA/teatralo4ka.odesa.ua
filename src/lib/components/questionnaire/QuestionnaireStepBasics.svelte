<script lang="ts">
	import { Loader2 } from 'lucide-svelte';
	import { asset } from '$app/paths';
	import { computeYearGridLayout, splitYearsIntoRows } from '$lib/utils/yearGridLayout';
	import QuestionnaireYearPicker from './QuestionnaireYearPicker.svelte';
	import type { GraduateIndexEntry } from '$lib/data/graduates';
	import type { SubmissionVariant } from '$lib/schemas/submissions';

	interface Props {
		variant: SubmissionVariant;
		yearsList: number[];
		activeYear: number | null;
		matchedPeople: GraduateIndexEntry[];
		loadingProfile: boolean;
		existingGraduateId: string | undefined;
		personQuery: string;
		onSelectYear: (y: number | null) => void;
		onPickPerson: (p: GraduateIndexEntry) => void;
		onClearPerson?: () => void;
	}

	let {
		variant,
		yearsList,
		activeYear,
		matchedPeople,
		loadingProfile,
		existingGraduateId,
		personQuery = $bindable(),
		onSelectYear,
		onPickPerson,
		onClearPerson
	}: Props = $props();

	function initials(fullName: string): string {
		return fullName
			.split(/\s+/)
			.slice(0, 2)
			.map((w) => w[0] ?? '')
			.join('')
			.toUpperCase();
	}

	function selectYear(y: number | null) {
		onSelectYear(y);
	}

	let gridLayout = $state({ cols: 7, fontPx: 20, padY: 10, gapPx: 8 });
	const visibleYears = $derived(yearsList.filter((y) => y !== activeYear));
	const visibleYearsCount = $derived(visibleYears.length);
	const heroYearRows = $derived(splitYearsIntoRows(visibleYears, gridLayout.cols));

	function attachAdaptiveYearGrid(node: HTMLElement) {
		const update = () => {
			const w = node.clientWidth;
			const rect = node.getBoundingClientRect();
			const modalBody = node.closest('.form-modal__body');
			const card = node.closest('.gq__card') as HTMLElement | null;
			const root = node.closest('.gq') as HTMLElement | null;
			const bottomEl = root?.querySelector('.gq__bottom');
			const bottomH = bottomEl?.getBoundingClientRect().height ?? 72;
			const cardPadBottom = card ? parseFloat(getComputedStyle(card).paddingBottom) || 16 : 16;
			const rootGap = root ? parseFloat(getComputedStyle(root).rowGap) || 12 : 12;
			const belowReserve = bottomH + cardPadBottom + rootGap + 6;
			let availH: number;
			if (modalBody) {
				const bodyRect = modalBody.getBoundingClientRect();
				const usedAbove = Math.max(0, rect.top - bodyRect.top);
				availH = Math.max(130, bodyRect.height - usedAbove - belowReserve);
			} else {
				const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
				availH = Math.max(160, vh - Math.max(0, rect.top) - belowReserve);
			}
			gridLayout = computeYearGridLayout(visibleYearsCount, w, availH);
		};
		requestAnimationFrame(update);
		const ro = new ResizeObserver(update);
		ro.observe(node);
		const modalBody = node.closest('.form-modal__body');
		if (modalBody) ro.observe(modalBody);
		if (typeof window !== 'undefined') window.addEventListener('resize', update);
		return () => {
			ro.disconnect();
			if (typeof window !== 'undefined') window.removeEventListener('resize', update);
		};
	}
</script>

<p class="gq__intro" data-testid="gq-step-1-intro-text">
	{#if variant === 'student'}
		Учень Одеської Театральної Школи? Обери рік вступу!
	{:else}
		Випускник ДТШ/МТШ/ОТШ? Обери рік випуску!
	{/if}
</p>

<section class="gq__card gq__card--basics" class:gq__card--year-picked={activeYear !== null} data-testid="gq-step-1-section">
	{#if activeYear !== null}
		<QuestionnaireYearPicker {yearsList} {activeYear} onSelectYear={selectYear} />

		<div class="gq__field">
			<input
				id="gq-person-search"
				type="search"
				bind:value={personQuery}
				placeholder="Швидкий пошук за прізвищем або іменем..."
				class="gq__input"
			/>
			{#if loadingProfile}
				<p class="gq__muted"><Loader2 size={14} class="spinner" aria-hidden="true" /> Підвантажуємо вашу анкету…</p>
			{/if}
			{#if matchedPeople.length > 0}
				<div class="gq__people-grid" data-testid="gq-people-list">
					{#each matchedPeople as person (person.id)}
						<button
							type="button"
							class="gq__person-dot"
							class:is-selected={existingGraduateId === person.id}
							aria-label={person.name}
							data-tooltip={person.name}
							onclick={() => onPickPerson(person)}
							data-testid="gq-person-{person.id}-btn"
						>
							{#if person.hasPhoto}
								<img src={asset(`/graduates/${person.slug}-96.webp`)} alt="" width="52" height="52" loading="lazy" class="gq__person-avatar" />
							{:else}
								<span class="gq__person-initials" aria-hidden="true">{initials(person.name)}</span>
							{/if}
						</button>
					{/each}
				</div>
			{:else}
				<p class="gq__muted">За цим роком/запитом нікого не знайдено — додайте себе вручну.</p>
			{/if}
			{#if existingGraduateId && onClearPerson}
				<button type="button" class="gq__link-btn" onclick={onClearPerson} data-testid="gq-clear-person-btn">
					Скинути вибір профілю й заповнити як нового
				</button>
			{/if}
		</div>
	{:else}
		<div class="gq__field">
			<div
				class="gq__years-rows"
				style="--yg-cols:{gridLayout.cols};--yg-font:{gridLayout.fontPx}px;--yg-pady:{gridLayout.padY}px;--yg-gap:{gridLayout.gapPx}px;"
				{@attach attachAdaptiveYearGrid}
				role="radiogroup"
				aria-label="Роки на вибір"
				data-testid="gq-year-list"
			>
				{#each heroYearRows as row, rIdx (rIdx)}
					<div class="gq__years-row">
						{#each row as y (y)}
							<button
								type="button"
								role="radio"
								aria-checked={false}
								class="gq__year-pill gq__year-pill--row"
								onclick={() => selectYear(y)}
								data-testid="gq-year-pill-{y}-btn"
							>
								{y}
							</button>
						{/each}
					</div>
				{/each}
			</div>
		</div>
	{/if}
</section>
