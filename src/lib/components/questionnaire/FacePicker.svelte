<script lang="ts">
	/**
	 * Люди на вибір — самі обличчя. На комп’ютері всі одразу, на телефоні у два
 * ряди з гортанням убік.
	 *
	 * З іменами в рядок вміщалося півтора чипа, і учениця не зрозуміла, що перелік
	 * гортається й у ньому є ще люди. Своїх майстрів і викладачів впізнають в
	 * обличчя; ім'я стоїть у тултіпі, а після вибору — у списку вище.
	 */
	import { t } from 'svelte-i18n';
	import { balancedRows } from '#lib/utils/balancedRows';
	import { getMasterAvatar } from '#lib/utils/questionnaireHelpers';

	interface Person {
		id: string;
		fullName: string;
		displayName?: string;
	}

	interface Props {
		people: Person[];
		kind: 'master' | 'teacher';
		onPick: (person: Person) => void;
	}

	let { people, kind, onPick }: Props = $props();

	let scrollable = $state(false);
	let more = $state(false);

	const FACE = 48;
	const GAP = 7;

	const initials = (name: string) =>
		name.split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();

	/** Рівні ряди (`balancedRows`): кожен наступний починається з першого стовпця. */
	function placeRows(node: HTMLElement, perRow: number) {
		const rows = balancedRows([...node.children] as HTMLElement[], perRow);
		node.style.gridTemplateColumns = `repeat(${rows.at(-1)?.length ?? 1}, ${FACE}px)`;
		for (const row of rows) row.forEach((face, i) => (face.style.gridColumnStart = i === 0 ? '1' : ''));
	}

	/**
	 * Коли не все вміщається, крайнє коло видно наполовину: ряд із цілих кіл
	 * читається як повний, і його ніхто не гортає. Колесо миші гортає вбік, бо
	 * смуги прокрутки тут немає.
	 */
	function rail(node: HTMLElement) {
		const columns = Math.ceil(people.length / 2);
		const edge = () => (more = node.scrollLeft + node.clientWidth < node.scrollWidth - 2);
		const layout = () => {
			const width = node.clientWidth - 4;
			// На широкому екрані гортати нема чого: усі одразу, рівними рядами.
			if (!getComputedStyle(node).gridAutoFlow.startsWith('column')) {
				scrollable = false;
				node.style.columnGap = '';
				placeRows(node, (width + GAP) / (FACE + GAP));
				edge();
				return;
			}
			node.style.gridTemplateColumns = '';
			for (const face of node.children) (face as HTMLElement).style.gridColumnStart = '';
			scrollable = columns * (FACE + GAP) - GAP > width;
			const whole = Math.max(1, Math.floor((width - FACE / 2) / (FACE + GAP)));
			node.style.columnGap = scrollable ? `${(width - (whole + 0.5) * FACE) / whole}px` : `${GAP}px`;
			edge();
		};
		const onWheel = (e: WheelEvent) => {
			if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
			const max = node.scrollWidth - node.clientWidth;
			const next = Math.max(0, Math.min(max, node.scrollLeft + e.deltaY));
			// На краю колесо повертається сторінці.
			if (next === node.scrollLeft) return;
			e.preventDefault();
			node.scrollLeft = next;
		};
		const observer = new ResizeObserver(layout);
		observer.observe(node);
		node.addEventListener('wheel', onWheel, { passive: false });
		node.addEventListener('scroll', edge, { passive: true });
		return () => {
			observer.disconnect();
			node.removeEventListener('wheel', onWheel);
			node.removeEventListener('scroll', edge);
		};
	}
</script>

<div class="faces" class:faces--more={more} data-testid="gq-{kind}-faces-panel" {@attach rail}>
	{#each people as person (person.id)}
		{@const src = getMasterAvatar(person.id, person.fullName)}
		{@const name = person.displayName || person.fullName}
		<button
			type="button"
			class="faces__btn"
			title={name}
			aria-label={name}
			onclick={() => onPick(person)}
			data-testid="gq-{kind}-chip-{person.id}-btn"
		>
			{#if src}
				<img {src} alt="" width="44" height="44" loading="lazy" />
			{:else}
				<span aria-hidden="true">{initials(person.fullName)}</span>
			{/if}
		</button>
	{/each}
</div>
<small class="gq__hint">{scrollable ? $t('questionnaire.facesScrollHint') : ''} {$t('questionnaire.facesSearchHint')}</small>

<style>
	.faces {
		display: grid;
		grid-template-columns: repeat(auto-fill, 48px);
		gap: 7px;
		padding: 3px 2px;
		min-width: 0;
	}
	@container (max-width: 720px) {
		.faces {
			grid-template-columns: none;
			grid-auto-flow: column;
			grid-template-rows: repeat(2, 48px);
			grid-auto-columns: 48px;
			overflow-x: auto;
			scrollbar-width: none;
		}
	}
	.faces--more { mask-image: linear-gradient(to right, #000 calc(100% - 2rem), transparent); }
	.faces__btn {
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		padding: 0;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 50%;
		background: var(--bg-page);
		color: var(--text-main);
		font-size: 0.8rem;
		font-weight: 700;
		cursor: pointer;
	}
	.faces__btn:hover,
	.faces__btn:focus-visible { border-color: var(--accent-primary); outline: 2px solid var(--accent-primary); outline-offset: -2px; }
	.faces__btn img { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; }
</style>
