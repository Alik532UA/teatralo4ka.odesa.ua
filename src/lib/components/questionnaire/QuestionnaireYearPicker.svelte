<script lang="ts">
	import { t } from 'svelte-i18n';
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';

	interface Props {
		yearsList: number[];
		activeYear: number | null;
		onSelectYear: (y: number | null) => void;
	}

	let { yearsList, activeYear, onSelectYear }: Props = $props();

	const ascYears = $derived([...yearsList].sort((a, b) => a - b));
	const activeIndex = $derived(activeYear !== null ? ascYears.indexOf(activeYear) : -1);
	const prevNeighbors = $derived(
		activeIndex > 0 ? ascYears.slice(Math.max(0, activeIndex - 3), activeIndex) : []
	);
	const nextNeighbors = $derived(
		activeIndex >= 0
			? ascYears.slice(activeIndex + 1, activeIndex + 4)
			: ascYears.slice(-3)
	);

	let maxNeighbors = $state(3);
	let stripEl: HTMLElement | undefined = $state();
	let prevBtnEl: HTMLButtonElement | undefined = $state();
	let heroBtnEl: HTMLButtonElement | undefined = $state();
	let nextBtnEl: HTMLButtonElement | undefined = $state();
	let leftSideEl: HTMLElement | undefined = $state();
	let measuredPillWidth = 0;

	const visiblePrevNeighbors = $derived(maxNeighbors > 0 ? prevNeighbors.slice(-maxNeighbors) : []);
	const visibleNextNeighbors = $derived(maxNeighbors > 0 ? nextNeighbors.slice(0, maxNeighbors) : []);

	function updateVisibleNeighbors() {
		if (!stripEl || !prevBtnEl || !heroBtnEl || !nextBtnEl || !leftSideEl) return;
		const stripWidth = stripEl.clientWidth;
		if (stripWidth <= 0) return;

		const stripStyle = getComputedStyle(stripEl);
		const stripGap = parseFloat(stripStyle.columnGap || stripStyle.gap) || 4;
		const sideStyle = getComputedStyle(leftSideEl);
		const sideGap = parseFloat(sideStyle.columnGap || sideStyle.gap) || 4;
		const sidePadX = (parseFloat(sideStyle.paddingLeft) || 0) + (parseFloat(sideStyle.paddingRight) || 0);

		const visibleNeighborBtns = stripEl.querySelectorAll<HTMLElement>('.gq__hero-neighbor');
		if (visibleNeighborBtns.length > 0) {
			let widest = 0;
			for (const btn of visibleNeighborBtns) {
				widest = Math.max(widest, btn.offsetWidth);
			}
			if (widest > 0) measuredPillWidth = Math.ceil(widest);
		}
		const pillW = measuredPillWidth > 0 ? measuredPillWidth : stripWidth <= 560 ? 50 : 62;

		const centerWidth =
			prevBtnEl.offsetWidth +
			heroBtnEl.offsetWidth +
			nextBtnEl.offsetWidth +
			stripGap * 4;
		const availPerSide = Math.floor((stripWidth - centerWidth) / 2) - sidePadX;

		let fit = 0;
		for (let count = 1; count <= 3; count++) {
			const needed = count * pillW + (count - 1) * sideGap;
			if (availPerSide >= needed + 2) fit = count;
			else break;
		}
		maxNeighbors = fit;
	}

	function attachAdaptiveNeighbors(node: HTMLElement) {
		const schedule = () => requestAnimationFrame(updateVisibleNeighbors);
		updateVisibleNeighbors();
		const ro = new ResizeObserver(() => {
			measuredPillWidth = 0;
			schedule();
		});
		ro.observe(node);
		if (heroBtnEl) ro.observe(heroBtnEl);
		if (typeof window !== 'undefined') window.addEventListener('resize', schedule);
		return () => {
			ro.disconnect();
			if (typeof window !== 'undefined') window.removeEventListener('resize', schedule);
		};
	}

	function stepYear(delta: -1 | 1) {
		if (ascYears.length === 0) return;
		if (activeIndex === -1) {
			onSelectYear(ascYears[ascYears.length - 1]);
			return;
		}
		const nextIdx = Math.min(ascYears.length - 1, Math.max(0, activeIndex + delta));
		onSelectYear(ascYears[nextIdx]);
	}

	let lastWheelAt = 0;
	function attachWheelSwitch(node: HTMLElement) {
		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			const now = Date.now();
			if (now - lastWheelAt < 75) return;
			const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
			if (d === 0) return;
			lastWheelAt = now;
			stepYear(d > 0 ? 1 : -1);
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'ArrowLeft') {
				e.preventDefault();
				stepYear(-1);
			} else if (e.key === 'ArrowRight') {
				e.preventDefault();
				stepYear(1);
			}
		};
		let swipePtrId: number | null = null;
		let startX = 0;
		let startY = 0;
		let lastStepX = 0;
		let swiped = false;
		let suppressClickUntil = 0;
		const onPointerDown = (e: PointerEvent) => {
			if (e.button !== 0 && e.pointerType === 'mouse') return;
			swipePtrId = e.pointerId;
			startX = e.clientX;
			startY = e.clientY;
			lastStepX = e.clientX;
			swiped = false;
		};
		const onPointerMove = (e: PointerEvent) => {
			if (swipePtrId !== e.pointerId) return;
			const totalDx = e.clientX - startX;
			const totalDy = e.clientY - startY;
			if (!swiped && Math.abs(totalDx) >= 18 && Math.abs(totalDx) > Math.abs(totalDy) * 1.1) {
				swiped = true;
			}
			if (!swiped) return;
			const stepDx = e.clientX - lastStepX;
			if (Math.abs(stepDx) >= 34) {
				stepYear(stepDx < 0 ? 1 : -1);
				lastStepX = e.clientX;
			}
		};
		const onPointerUpOrCancel = (e: PointerEvent) => {
			if (swipePtrId !== e.pointerId) return;
			const totalDx = e.clientX - startX;
			const totalDy = e.clientY - startY;
			if (!swiped && Math.abs(totalDx) >= 24 && Math.abs(totalDx) > Math.abs(totalDy) * 1.1) {
				swiped = true;
				stepYear(totalDx < 0 ? 1 : -1);
			}
			if (swiped) suppressClickUntil = Date.now() + 260;
			swipePtrId = null;
			swiped = false;
		};
		const onClickCapture = (e: MouseEvent) => {
			if (Date.now() < suppressClickUntil) {
				e.preventDefault();
				e.stopPropagation();
			}
		};
		node.addEventListener('wheel', onWheel, { passive: false });
		node.addEventListener('keydown', onKey);
		node.addEventListener('pointerdown', onPointerDown);
		node.addEventListener('pointermove', onPointerMove);
		node.addEventListener('pointerup', onPointerUpOrCancel);
		node.addEventListener('pointercancel', onPointerUpOrCancel);
		node.addEventListener('click', onClickCapture, true);
		return () => {
			node.removeEventListener('wheel', onWheel);
			node.removeEventListener('keydown', onKey);
			node.removeEventListener('pointerdown', onPointerDown);
			node.removeEventListener('pointermove', onPointerMove);
			node.removeEventListener('pointerup', onPointerUpOrCancel);
			node.removeEventListener('pointercancel', onPointerUpOrCancel);
			node.removeEventListener('click', onClickCapture, true);
		};
	}

	$effect(() => {
		void activeYear;
		updateVisibleNeighbors();
	});
</script>

<div
	bind:this={stripEl}
	class="gq__hero-strip"
	data-testid="gq-hero-year-panel"
	{@attach attachWheelSwitch}
	{@attach attachAdaptiveNeighbors}
	role="group"
	aria-label={$t('questionnaire.yearPickerAria')}
>
	<div bind:this={leftSideEl} class="gq__hero-side gq__hero-side--left">
		{#each visiblePrevNeighbors as y (y)}
			<button type="button" class="gq__hero-neighbor" onclick={() => onSelectYear(y)} data-testid="gq-year-neighbor-{y}-btn">{y}</button>
		{/each}
	</div>

	<button
		bind:this={prevBtnEl}
		type="button"
		class="gq__hero-arrow"
		aria-label={$t('questionnaire.yearPrevAria')}
		disabled={activeIndex === 0}
		onclick={() => stepYear(-1)}
		data-testid="gq-year-prev-btn"
	>
		<ChevronLeft size={20} aria-hidden="true" />
	</button>

	<button
		bind:this={heroBtnEl}
		type="button"
		class="gq__hero-year"
		title={$t('questionnaire.yearAllTitle')}
		onclick={() => onSelectYear(null)}
		data-testid="gq-hero-year-btn"
	>
		<span class="gq__hero-year-num">{activeYear ?? $t('questionnaire.yearAllLabel')}</span>
	</button>

	<button
		bind:this={nextBtnEl}
		type="button"
		class="gq__hero-arrow"
		aria-label={$t('questionnaire.yearNextAria')}
		disabled={activeIndex === ascYears.length - 1}
		onclick={() => stepYear(1)}
		data-testid="gq-year-next-btn"
	>
		<ChevronRight size={20} aria-hidden="true" />
	</button>

	<div class="gq__hero-side gq__hero-side--right">
		{#each visibleNextNeighbors as y (y)}
			<button type="button" class="gq__hero-neighbor" onclick={() => onSelectYear(y)} data-testid="gq-year-neighbor-{y}-btn">{y}</button>
		{/each}
	</div>
</div>
