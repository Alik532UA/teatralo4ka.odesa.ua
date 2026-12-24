/**
 * Смужка автоперегортання на Web Animations API — без жодного кадру головного
 * потоку.
 *
 * ## Чому не `requestAnimationFrame`
 *
 * Доти смужку в картці випускника рухав цикл `rAF`, що щокадру писав `width`.
 * Картка відкрита поверх галактики, а там 518 анімованих зірок: кожен такий
 * кадр змушував браузер заново перераховувати стилі їх усіх. Анімацію
 * `translate` браузер веде на композиторі, і головний потік мовчить.
 *
 * ## Поведінка та сама
 *
 * Без уваги смужка лінійно доходить до кінця й перегортає. Під курсором чи
 * фокусом вона плавно відмотується до 3 % і чекає — за тією самою формулою, що й
 * `tickCarouselProgress`, лише розв'язаною наперед (`rewindProgress`), тож увесь
 * шлях відмотування віддається браузеру одним набором кадрів.
 *
 * Смужка має бути на всю ширину доріжки з `overflow: hidden`: заповнення тут —
 * це зсув, а не ширина.
 */
const FLOOR = 0.03;
const POWER = 1.6;

/** Скільки відмотування описано кадрами; далі смужка практично нерухома. */
const REWIND_SPAN_MS = 120_000;
const REWIND_STEPS = 48;

/** Де буде смужка через `elapsedMs` відмотування, яке почалося з `from` (0..1). */
export function rewindProgress(from: number, elapsedMs: number, totalMs: number): number {
	const range = 1 - FLOOR;
	const start = (from - FLOOR) / range;
	if (start <= 0) return FLOOR;
	const exponent = POWER - 1;
	const left = Math.pow(
		Math.pow(start, -exponent) + (exponent * elapsedMs) / (range * totalMs),
		-1 / exponent
	);
	return FLOOR + range * left;
}

const shift = (progress: number) => `${((progress - 1) * 100).toFixed(3)}% 0`;

/** Кадри відмотування: спочатку часті, бо саме там смужка рухається помітно. */
export function rewindKeyframes(from: number, totalMs: number): Keyframe[] {
	return Array.from({ length: REWIND_STEPS + 1 }, (_, i) => {
		const offset = (i / REWIND_STEPS) ** 2;
		return { offset, translate: shift(rewindProgress(from, offset * REWIND_SPAN_MS, totalMs)) };
	});
}

export interface AutoProgress {
	setEngaged(engaged: boolean): void;
	destroy(): void;
}

export function createAutoProgress(
	bar: HTMLElement,
	options: { durationMs: number; engaged: boolean; onAdvance: () => void }
): AutoProgress {
	const { durationMs, onAdvance } = options;
	const fill = bar.animate([{ translate: shift(0) }, { translate: shift(1) }], {
		duration: durationMs,
		fill: 'both'
	});
	fill.onfinish = () => onAdvance();

	let rewind: Animation | null = null;
	let rewindFrom = 0;
	let engaged = false;

	const current = () => rewind ?? fill;
	const progress = () =>
		rewind
			? rewindProgress(rewindFrom, Number(rewind.currentTime ?? 0), durationMs)
			: Math.min(1, Number(fill.currentTime ?? 0) / durationMs);

	/* У згорнутій вкладці смужка стоїть: повернувшись, людина бачить те, що лишила. */
	const onVisibility = () => (document.hidden ? current().pause() : current().play());
	document.addEventListener('visibilitychange', onVisibility);

	const setEngaged = (value: boolean) => {
		if (value === engaged) return;
		engaged = value;
		if (value) {
			rewindFrom = progress();
			fill.pause();
			rewind = bar.animate(rewindKeyframes(rewindFrom, durationMs), {
				duration: REWIND_SPAN_MS,
				fill: 'forwards'
			});
		} else {
			const reached = progress();
			rewind?.cancel();
			rewind = null;
			fill.currentTime = reached * durationMs;
			fill.play();
		}
		if (document.hidden) current().pause();
	};

	setEngaged(options.engaged);
	if (document.hidden) current().pause();

	return {
		setEngaged,
		destroy() {
			document.removeEventListener('visibilitychange', onVisibility);
			fill.onfinish = null;
			fill.cancel();
			rewind?.cancel();
		}
	};
}
