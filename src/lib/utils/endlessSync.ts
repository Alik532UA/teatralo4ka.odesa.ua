const CAROUSEL_TRACK_SELECTOR = '.focus-track, .gc-track';
const ANIMATED_SELECTOR = '.focus-track, .gc-track, .hero__image';

/**
 * Косметична мутація прогрес-бару автопрокрутки (`f-dot-progress`) біжить на
 * кожному кадрі `rAF`. Без цього фільтра `MutationObserver` змушував би
 * `endless` наново клонувати 1500+ DOM-вузлів що-250 мс під час скролу.
 */
export function isCosmeticBandMutation(record: MutationRecord): boolean {
	if (record.type !== 'attributes' || record.attributeName !== 'style') return false;
	return record.target instanceof Element && record.target.classList.contains('f-dot-progress');
}

/** Чи триває зараз CSS-перехід у каруселях або на головному фото. */
export function hasRunningTransition(band: HTMLElement): boolean {
	for (const el of band.querySelectorAll(ANIMATED_SELECTOR)) {
		if (
			typeof el.getAnimations === 'function' &&
			el.getAnimations().some((a) => a.playState === 'running')
		) {
			return true;
		}
	}
	return false;
}

/**
 * Клонує живу смугу головної у статичний розгін `.endless-runway`.
 *
 * - Зберігає поточну координату `transform` для каруселей, які зараз у русі,
 *   замість телепортації в кінцеве значення inline-стилю.
 * - Прибирає дублікати `id`, `data-testid`, `tabindex`.
 * - Знімає незавершені інлайнові `opacity: 0` від `installImageReveal` і ставить
 *   `loading="eager"`, щоб у розгоні не з'являлися невидимі картки новин.
 */
export function cloneEndlessBand(band: HTMLElement, offsetTopPx: number): HTMLElement {
	const midFlightTransforms = new Map<number, string>();
	const liveTracks = band.querySelectorAll<HTMLElement>(CAROUSEL_TRACK_SELECTOR);
	liveTracks.forEach((track, idx) => {
		const isRunning =
			typeof track.getAnimations === 'function' &&
			track.getAnimations().some((a) => a.playState === 'running');
		if (!isRunning) return;
		const matrix = getComputedStyle(track).transform;
		if (matrix && matrix !== 'none') {
			midFlightTransforms.set(idx, matrix);
		}
	});

	const copy = band.cloneNode(true) as HTMLElement;
	copy.removeAttribute('data-endless-band');

	for (const el of copy.querySelectorAll('[id], [data-testid], [tabindex]')) {
		el.removeAttribute('id');
		el.removeAttribute('data-testid');
		el.removeAttribute('tabindex');
	}

	if (midFlightTransforms.size > 0) {
		const clonedTracks = copy.querySelectorAll<HTMLElement>(CAROUSEL_TRACK_SELECTOR);
		for (const [idx, matrix] of midFlightTransforms) {
			const target = clonedTracks[idx];
			if (target) target.style.transform = matrix;
		}
	}

	for (const img of copy.querySelectorAll('img')) {
		img.loading = 'eager';
		img.setAttribute('data-revealed', '');
		img.style.removeProperty('transition');
		if (img.style.opacity === '0') {
			img.style.removeProperty('opacity');
		}
	}

	copy.style.position = 'absolute';
	copy.style.left = '0';
	copy.style.right = '0';
	copy.style.top = `${offsetTopPx}px`;

	return copy;
}
