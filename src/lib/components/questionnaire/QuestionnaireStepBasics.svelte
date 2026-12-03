<script lang="ts">
	import { t } from 'svelte-i18n';
	import { browser } from '$app/env';
	import { staticAsset } from '#lib/utils/asset';
	import { tick } from 'svelte';
	import { Loader2 } from '@lucide/svelte';
		import { computeYearGridLayout, splitYearsIntoRows } from '#lib/utils/yearGridLayout';
	import { computeAvatarGridSize } from '#lib/utils/avatarGridLayout';
	import { animateYearPickAndAvatars, prefersReducedMotion } from '#lib/utils/questionnaireAnimations';
	import QuestionnaireYearPicker from './QuestionnaireYearPicker.svelte';
	import type { GraduateIndexEntry } from '#lib/data/graduates';
	import type { SubmissionVariant } from '#lib/schemas/submissions';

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
		return fullName.split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();
	}

	let basicsEl = $state<HTMLElement | null>(null);
	let pendingHeroFromRect: DOMRect | null = null;
	let lastAnimatedAvatarYear: number | null = null;

	function selectYear(y: number | null, sourceEl?: HTMLElement) {
		if (y !== null && activeYear === null && sourceEl && browser && !prefersReducedMotion()) {
			pendingHeroFromRect = sourceEl.getBoundingClientRect();
		} else {
			pendingHeroFromRect = null;
		}
		onSelectYear(y);
	}

	let gridLayout = $state({ cols: 7, fontPx: 20, padY: 10, gapPx: 8 });
	let avatarGridLayout = $state({ sizePx: 52, gapPx: 8, padY: 6 });
	const visibleYears = $derived(yearsList.filter((y) => y !== activeYear));
	const visibleYearsCount = $derived(visibleYears.length);
	const heroYearRows = $derived(splitYearsIntoRows(visibleYears, gridLayout.cols));
	const heroRowOffsets = $derived.by(() => {
		const offsets: number[] = [];
		let acc = 0;
		for (const row of heroYearRows) {
			offsets.push(acc);
			acc += row.length;
		}
		return offsets;
	});

	$effect(() => {
		const year = activeYear;
		const root = basicsEl;
		if (!browser || !root) return;
		if (year === null) {
			lastAnimatedAvatarYear = null;
			return;
		}
		if (prefersReducedMotion()) {
			pendingHeroFromRect = null;
			lastAnimatedAvatarYear = year;
			return;
		}
		const fromRect = pendingHeroFromRect;
		pendingHeroFromRect = null;
		const shouldAnimatePeople = lastAnimatedAvatarYear !== year;
		lastAnimatedAvatarYear = year;
		void tick().then(() => animateYearPickAndAvatars(root, fromRect, shouldAnimatePeople));
	});

	function attachAdaptiveAvatarGrid(node: HTMLElement, count: number) {
		let lastW = -1;
		let lastAvailH = -1;
		const update = () => {
			const w = node.clientWidth;
			const gq = node.closest('.gq') as HTMLElement | null;
			const modalBody = node.closest('.form-modal__body') as HTMLElement | null;
			const card = node.closest('.gq__card') as HTMLElement | null;
			if (!gq || w <= 0) return;
			const nodeTop = node.getBoundingClientRect().top;
			const bodyTop = modalBody ? modalBody.getBoundingClientRect().top : 0;
			const bodyBottom = modalBody
				? modalBody.getBoundingClientRect().bottom
				: typeof window !== 'undefined' ? window.innerHeight : 800;
			const bottomEl = gq.querySelector('.gq__bottom');
			const bottomH = bottomEl ? bottomEl.getBoundingClientRect().height : 72;
			const cardPadBottom = card ? parseFloat(getComputedStyle(card).paddingBottom) || 16 : 16;
			const rootGap = parseFloat(getComputedStyle(gq).rowGap) || 12;
			const availH = Math.max(90, bodyBottom - Math.max(bodyTop, nodeTop) - bottomH - cardPadBottom - rootGap - 8);
			if (Math.abs(w - lastW) <= 1 && Math.abs(availH - lastAvailH) <= 1) return;
			lastW = w;
			lastAvailH = availH;
			avatarGridLayout = computeAvatarGridSize(count, w, availH);
		};
		update();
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

	function attachAdaptiveYearGrid(node: HTMLElement) {
		const update = () => {
			const w = node.clientWidth;
			const rect = node.getBoundingClientRect();
			const modalBody = node.closest('.form-modal__body');
			const card = node.closest('.gq__card') as HTMLElement | null;
			const root = node.closest('.gq') as HTMLElement | null;
			const bottomH = root?.querySelector('.gq__bottom')?.getBoundingClientRect().height ?? 72;
			const cardPadBottom = card ? parseFloat(getComputedStyle(card).paddingBottom) || 16 : 16;
			const rootGap = root ? parseFloat(getComputedStyle(root).rowGap) || 12 : 12;
			const belowReserve = bottomH + cardPadBottom + rootGap + 6;
			const availH = modalBody
				? Math.max(130, modalBody.getBoundingClientRect().height - Math.max(0, rect.top - modalBody.getBoundingClientRect().top) - belowReserve)
				: Math.max(160, (typeof window !== 'undefined' ? window.innerHeight : 800) - Math.max(0, rect.top) - belowReserve);
			gridLayout = computeYearGridLayout(visibleYearsCount, w, availH);
		};
		update();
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
		<span class="gq__phrase">{$t('questionnaire.basicsStudentQ')}</span>
		<span class="gq__phrase">{$t('questionnaire.basicsStudentPrompt')}</span>
	{:else}
		<span class="gq__phrase">{$t('questionnaire.basicsGradQ')}</span>
		<span class="gq__phrase">{$t('questionnaire.basicsGradPrompt')}</span>
	{/if}
</p>

<section
	bind:this={basicsEl}
	class="gq__card gq__card--basics"
	class:gq__card--year-picked={activeYear !== null}
	data-testid="gq-step-1-section"
>
	{#if activeYear !== null}
		<QuestionnaireYearPicker {yearsList} {activeYear} onSelectYear={selectYear} />

		<div class="gq__field">
			<input
				id="gq-person-search"
				type="search"
				bind:value={personQuery}
				placeholder={$t('questionnaire.basicsSearchPlaceholder')}
				class="gq__input"
			/>
			{#if loadingProfile}
				<p class="gq__muted"><Loader2 size={14} class="spinner" aria-hidden="true" /> {$t('questionnaire.loadingProfile')}</p>
			{/if}
			{#if matchedPeople.length > 0}
				<div
					class="gq__people-grid"
					style="--gq-avatar-size:{avatarGridLayout.sizePx}px;--gq-avatar-gap:{avatarGridLayout.gapPx}px;--gq-avatar-pad:{avatarGridLayout.padY}px;"
					{@attach (node) => attachAdaptiveAvatarGrid(node, matchedPeople.length)}
					data-testid="gq-people-list"
				>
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
								<img src={staticAsset(`graduates/${person.slug}-96.webp`)} alt="" width="52" height="52" loading="lazy" class="gq__person-avatar" />
							{:else}
								<span class="gq__person-initials" aria-hidden="true">{initials(person.name)}</span>
							{/if}
						</button>
					{/each}
				</div>
			{:else}
				<p class="gq__muted">{$t('questionnaire.basicsNoMatch')}</p>
			{/if}
			{#if existingGraduateId && onClearPerson}
				<button type="button" class="gq__link-btn" onclick={onClearPerson} data-testid="gq-clear-person-btn">
					{$t('questionnaire.resetPickedProfile')}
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
				aria-label={$t('questionnaire.basicsYearsGridAria')}
				data-testid="gq-year-list"
			>
				{#each heroYearRows as row, rIdx (rIdx)}
					<div class="gq__years-row">
						{#each row as y, cIdx (y)}
							<button
								type="button"
								role="radio"
								aria-checked={false}
								class="gq__year-pill gq__year-pill--row"
								style="--yg-idx:{heroRowOffsets[rIdx] + cIdx};"
								onclick={(e) => selectYear(y, e.currentTarget)}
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
