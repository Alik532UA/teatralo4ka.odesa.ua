<script lang="ts">
	import { ChevronLeft, ChevronRight } from 'lucide-svelte';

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
		node.addEventListener('wheel', onWheel, { passive: false });
		node.addEventListener('keydown', onKey);
		return () => {
			node.removeEventListener('wheel', onWheel);
			node.removeEventListener('keydown', onKey);
		};
	}
</script>

<div
	class="gq__hero-strip"
	data-testid="gq-hero-year-panel"
	{@attach attachWheelSwitch}
	role="group"
	aria-label="Перемикач року"
>
	<div class="gq__hero-side gq__hero-side--left">
		{#each prevNeighbors as y (y)}
			<button type="button" class="gq__hero-neighbor" onclick={() => onSelectYear(y)} data-testid="gq-year-neighbor-{y}-btn">{y}</button>
		{/each}
	</div>

	<button
		type="button"
		class="gq__hero-arrow"
		aria-label="Попередній рік"
		disabled={activeIndex === 0}
		onclick={() => stepYear(-1)}
		data-testid="gq-year-prev-btn"
	>
		<ChevronLeft size={20} aria-hidden="true" />
	</button>

	<button
		type="button"
		class="gq__hero-year"
		title="Повернутися до таблиці всіх років"
		onclick={() => onSelectYear(null)}
		data-testid="gq-hero-year-btn"
	>
		<span class="gq__hero-year-num">{activeYear ?? 'Усі'}</span>
	</button>

	<button
		type="button"
		class="gq__hero-arrow"
		aria-label="Наступний рік"
		disabled={activeIndex === ascYears.length - 1}
		onclick={() => stepYear(1)}
		data-testid="gq-year-next-btn"
	>
		<ChevronRight size={20} aria-hidden="true" />
	</button>

	<div class="gq__hero-side gq__hero-side--right">
		{#each nextNeighbors as y (y)}
			<button type="button" class="gq__hero-neighbor" onclick={() => onSelectYear(y)} data-testid="gq-year-neighbor-{y}-btn">{y}</button>
		{/each}
	</div>
</div>
