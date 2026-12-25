import type { Attachment } from 'svelte/attachments';

/**
 * Гортання галереї колесом і пальцем (UI-UX-v9).
 *
 * Окремо від лайтбокса, бо це інша відповідальність: тут немає нічого про
 * вигляд — лише «який рух означає наступну світлину». Обидва жести мають ту
 * саму пастку з порогом, і тримати їх поруч дешевше, ніж повторювати її двічі.
 *
 * Атачментом, а не набором обробників у розмітці: `wheel` доводиться вішати з
 * `passive: false`, інакше `preventDefault()` мовчки не діє — а таких
 * налаштувань з атрибута не передати.
 *
 * ## Використання
 *
 * ```svelte
 * <div {@attach galleryGestures({ count: () => images.length, next, prev })}>…</div>
 * ```
 *
 * `count` — функція навмисно: інакше кількість читалася б під час створення
 * атачмента й робила б його залежним від неї, тобто кожне поповнення галереї
 * перевішувало б слухачі заново.
 */

export interface GalleryGestureOptions {
	/** Скільки світлин у галереї. Менше двох — гортати нема чого. */
	count: () => number;
	next: () => void;
	prev: () => void;
	/**
	 * Селектор ділянок, де колесо належить самій ділянці, а не галереї —
	 * стрічка прев'ю має прокручуватися, а не перегортати світлини.
	 */
	ignore?: string;
	/**
	 * Режим обробки колеса миші:
	 * • 'all' (типово) — вертикальне колесо перегортає світлини (для модального лайтбокса).
	 * • 'horizontal' — лише горизонтальне колесо або Shift+колесо (для інлайнових банерів, щоб не блокувати вертикальний скрол сторінки).
	 * • 'none' — колесо не обробляється взагалі (лише touch-жести).
	 */
	wheelMode?: 'all' | 'horizontal' | 'none';
}

/**
 * Колесо: не «одна подія — одна світлина».
 *
 * Тачпад за один рух пальця видає їх десятками, і галерея пролітала б до
 * кінця від найменшого жесту. Тому зсув накопичується, крок робиться на кожні
 * `WHEEL_STEP` пікселів, а пауза довша за `WHEEL_GAP` починає відлік заново:
 * інакше два окремі повільні рухи склалися б в один крок.
 */
const WHEEL_STEP = 60;
const WHEEL_GAP = 220;

/**
 * Скільки після прокрутки ПОЗА галереєю колесо ще належить сторінці. Інакше
 * галерея, під’їхавши під нерухомий курсор, перехоплювала колесо, і дійти до
 * тексту під нею було не можна.
 */
const SCROLL_LATCH = 400;

/** Поріг свайпу, px. Менше — і галерея гортається від тремтіння пальця. */
const SWIPE_MIN = 40;

export function galleryGestures(options: GalleryGestureOptions): Attachment {
	return (node) => {
		const element = node as HTMLElement;

		let wheelAcc = 0;
		let wheelAt = 0;
		let touchFrom = 0;
		let touchTo = 0;
		let outsideAt = -Infinity;

		function onOutsideWheel(e: WheelEvent) {
			if (!element.contains(e.target as Node)) outsideAt = performance.now();
		}

		function onWheel(e: WheelEvent) {
			if (options.count() <= 1) return;
			if (options.wheelMode === 'none') return;
			if (options.ignore && (e.target as Element | null)?.closest(options.ignore)) return;

			let delta = e.deltaY;
			if (options.wheelMode === 'horizontal') {
				const isHorizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 0;
				const isShift = e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && Math.abs(e.deltaY) > 0;
				if (!isHorizontal && !isShift) return;
				delta = isShift ? e.deltaY : e.deltaX;
			}

			const now = performance.now();
			// Сторінку вже гортали й галерея сама опинилася під курсором.
			if (now - outsideAt < SCROLL_LATCH) {
				outsideAt = now;
				return;
			}
			e.preventDefault();

			if (now - wheelAt > WHEEL_GAP) wheelAcc = 0;
			wheelAt = now;
			wheelAcc += delta;

			if (wheelAcc >= WHEEL_STEP) {
				options.next();
				wheelAcc = 0;
			} else if (wheelAcc <= -WHEEL_STEP) {
				options.prev();
				wheelAcc = 0;
			}
		}

		function onTouchStart(e: TouchEvent) {
			touchFrom = e.touches[0].clientX;
			touchTo = touchFrom;
		}

		function onTouchMove(e: TouchEvent) {
			touchTo = e.touches[0].clientX;
		}

		function onTouchEnd() {
			const shift = touchFrom - touchTo;
			if (Math.abs(shift) < SWIPE_MIN) return;
			if (shift > 0) options.next();
			else options.prev();
		}

		// `passive: false` лише для колеса: воно єдине знімає типову поведінку.
		if (options.wheelMode !== 'none') {
			element.addEventListener('wheel', onWheel, { passive: false });
			window.addEventListener('wheel', onOutsideWheel, { passive: true, capture: true });
		}
		element.addEventListener('touchstart', onTouchStart, { passive: true });
		element.addEventListener('touchmove', onTouchMove, { passive: true });
		element.addEventListener('touchend', onTouchEnd, { passive: true });

		return () => {
			if (options.wheelMode !== 'none') {
				element.removeEventListener('wheel', onWheel);
				window.removeEventListener('wheel', onOutsideWheel, { capture: true });
			}
			element.removeEventListener('touchstart', onTouchStart);
			element.removeEventListener('touchmove', onTouchMove);
			element.removeEventListener('touchend', onTouchEnd);
		};
	};
}
