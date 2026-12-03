const CAROUSEL_TRACK_SELECTOR = '.focus-track, .gc-track';
const HERO_IMG_SELECTOR = '.hero__image';
const ACTIVE_CARD_SELECTOR = '.focus-card';
const DOT_SELECTOR = '.f-dot, .gc-dot';
const ANIMATED_SELECTOR = '.focus-track, .gc-track, .focus-card, .hero__image';

function hasActiveAnimation(el: Element): boolean {
	return (
		typeof el.getAnimations === 'function' &&
		el.getAnimations().some((a) => a.playState === 'running')
	);
}

/**
 * Косметична мутація прогрес-бару автопрокрутки (`f-dot-progress`) біжить на
 * кожному кадрі `rAF`. Без цього фільтра `MutationObserver` змушував би
 * `endless` наново клонувати 1500+ DOM-вузлів що-250 мс під час скролу.
 */
export function isCosmeticBandMutation(record: MutationRecord): boolean {
	if (record.type !== 'attributes' || record.attributeName !== 'style') return false;
	return record.target instanceof Element && record.target.classList.contains('f-dot-progress');
}

/**
 * Мутація, яка змінює лише візуальний стан каруселей або героя (позиція треку,
 * активний слайд, крапка пагінації, прогрес-бар) без зміни структури секцій.
 * Такі зміни синхронізуються легким `syncRunwayState()` без переклонування DOM.
 */
export function isVisualOnlyMutation(record: MutationRecord): boolean {
	if (record.type === 'attributes') {
		if (!(record.target instanceof Element)) return false;
		if (record.attributeName !== 'style' && record.attributeName !== 'class') return false;
		return (
			record.target.classList.contains('f-dot-progress') ||
			record.target.matches(
				`${CAROUSEL_TRACK_SELECTOR}, ${HERO_IMG_SELECTOR}, ${ACTIVE_CARD_SELECTOR}, ${DOT_SELECTOR}`
			)
		);
	}
	if (record.type === 'childList') {
		return (
			record.target instanceof Element && record.target.classList.contains('f-dot-track')
		);
	}
	return false;
}

/** Чи триває зараз CSS-перехід у каруселях, картках або на головному фото. */
export function hasRunningTransition(band: HTMLElement): boolean {
	for (const el of band.querySelectorAll(ANIMATED_SELECTOR)) {
		if (hasActiveAnimation(el)) return true;
	}
	return false;
}

function syncDotTracks(band: HTMLElement, copy: HTMLElement): boolean {
	const liveTracks = band.querySelectorAll<HTMLElement>('.f-dot-track');
	const copyTracks = copy.querySelectorAll<HTMLElement>('.f-dot-track');
	if (liveTracks.length !== copyTracks.length) return false;

	liveTracks.forEach((liveTrack, idx) => {
		const copyTrack = copyTracks[idx];
		const liveBar = liveTrack.firstElementChild as HTMLElement | null;
		const copyBar = copyTrack.firstElementChild as HTMLElement | null;
		if (!liveBar && copyBar) {
			copyTrack.replaceChildren();
		} else if (liveBar && !copyBar) {
			copyTrack.replaceChildren(liveBar.cloneNode(true));
		} else if (liveBar && copyBar) {
			copyBar.style.width = liveBar.style.width;
		}
	});
	return true;
}

/**
 * Точковий 60fps-дзеркальний синк стану живих каруселей і героя у вже
 * змонтовану копію розгону без перебудови DOM. Повертає `false`, якщо кількість
 * елементів розійшлася й потрібен повний реклон (`cloneEndlessBand`).
 */
export function syncRunwayState(band: HTMLElement, host: HTMLElement): boolean {
	const copy = host.firstElementChild as HTMLElement | null;
	if (!copy) return false;

	const liveTracks = band.querySelectorAll<HTMLElement>(CAROUSEL_TRACK_SELECTOR);
	const copyTracks = copy.querySelectorAll<HTMLElement>(CAROUSEL_TRACK_SELECTOR);
	if (liveTracks.length !== copyTracks.length) return false;
	liveTracks.forEach((liveTrack, idx) => {
		const copyTrack = copyTracks[idx];
		if (hasActiveAnimation(liveTrack)) {
			const matrix = getComputedStyle(liveTrack).transform;
			if (matrix && matrix !== 'none') {
				copyTrack.style.transform = matrix;
				return;
			}
		}
		copyTrack.style.transform = liveTrack.style.transform;
	});

	const liveCards = band.querySelectorAll<HTMLElement>(ACTIVE_CARD_SELECTOR);
	const copyCards = copy.querySelectorAll<HTMLElement>(ACTIVE_CARD_SELECTOR);
	if (liveCards.length !== copyCards.length) return false;
	liveCards.forEach((liveCard, idx) => {
		const copyCard = copyCards[idx];
		copyCard.classList.toggle('is-active', liveCard.classList.contains('is-active'));
		if (hasActiveAnimation(liveCard)) {
			const cs = getComputedStyle(liveCard);
			if (cs.transform && cs.transform !== 'none') copyCard.style.transform = cs.transform;
			if (cs.opacity) copyCard.style.opacity = cs.opacity;
		} else {
			copyCard.style.removeProperty('transform');
			copyCard.style.removeProperty('opacity');
		}
	});

	const liveHeroes = band.querySelectorAll<HTMLElement>(HERO_IMG_SELECTOR);
	const copyHeroes = copy.querySelectorAll<HTMLElement>(HERO_IMG_SELECTOR);
	if (liveHeroes.length !== copyHeroes.length) return false;
	liveHeroes.forEach((liveImg, idx) => {
		const copyImg = copyHeroes[idx];
		copyImg.classList.toggle('active', liveImg.classList.contains('active'));
		if (hasActiveAnimation(liveImg)) {
			const op = getComputedStyle(liveImg).opacity;
			if (op) copyImg.style.opacity = op;
		} else {
			copyImg.style.removeProperty('opacity');
		}
	});

	const liveDots = band.querySelectorAll<HTMLElement>(DOT_SELECTOR);
	const copyDots = copy.querySelectorAll<HTMLElement>(DOT_SELECTOR);
	if (liveDots.length !== copyDots.length) return false;
	liveDots.forEach((liveDot, idx) => {
		copyDots[idx].classList.toggle('active', liveDot.classList.contains('active'));
	});

	return syncDotTracks(band, copy);
}

/**
 * Клонує живу смугу головної у статичний розгін `.endless-runway`.
 *
 * - Прибирає дублікати `id`, `data-testid`, `tabindex`.
 * - Синхронізує поточний кадр анімацій (`syncRunwayState`) без телепортації.
 * - Знімає незавершені інлайнові `opacity: 0` від `installImageReveal` і ставить
 *   `loading="eager"`, щоб у розгоні не з'являлися невидимі картки новин.
 */
export function cloneEndlessBand(band: HTMLElement, offsetTopPx: number): HTMLElement {
	const copy = band.cloneNode(true) as HTMLElement;
	copy.removeAttribute('data-endless-band');

	for (const el of copy.querySelectorAll('[id], [data-testid], [tabindex]')) {
		el.removeAttribute('id');
		el.removeAttribute('data-testid');
		el.removeAttribute('tabindex');
	}

	for (const img of copy.querySelectorAll('img')) {
		img.loading = 'eager';
		img.setAttribute('data-revealed', '');
		img.style.removeProperty('transition');
		if (img.style.opacity === '0') {
			img.style.removeProperty('opacity');
		}
	}

	const hostProxy = { firstElementChild: copy } as unknown as HTMLElement;
	syncRunwayState(band, hostProxy);

	copy.style.position = 'absolute';
	copy.style.left = '0';
	copy.style.right = '0';
	copy.style.top = `${offsetTopPx}px`;

	return copy;
}
