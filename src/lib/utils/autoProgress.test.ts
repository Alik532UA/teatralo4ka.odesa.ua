import { describe, expect, it } from 'vitest';
import { rewindKeyframes, rewindProgress } from './autoProgress';
import { tickCarouselProgress } from './carouselInteraction';

/**
 * Смужка відмотується на композиторі за формулою, розв'язаною наперед. Ці
 * перевірки тримають її на тій самій кривій, що й покроковий
 * `tickCarouselProgress`, за яким ходять решта каруселей.
 */
describe('rewindProgress', () => {
	const total = 6000;

	it.each([1, 0.7, 0.3, 0.05])('від %f збігається з покроковим відмотуванням', (from) => {
		let stepped = from;
		for (let ms = 1; ms <= 30_000; ms++) {
			stepped = tickCarouselProgress(stepped, 1, total, true).progress;
			if (ms % 1000 === 0) expect(rewindProgress(from, ms, total)).toBeCloseTo(stepped, 3);
		}
	});

	it('нижче трьох відсотків не опускається й одразу піднімає до них', () => {
		expect(rewindProgress(0, 0, total)).toBe(0.03);
		expect(rewindProgress(0.01, 5000, total)).toBe(0.03);
		expect(rewindProgress(1, 10 ** 9, total)).toBeGreaterThanOrEqual(0.03);
	});

	it('кадри йдуть від поточного місця вниз, без руху назад', () => {
		const frames = rewindKeyframes(0.8, total);
		const shifts = frames.map((f) => parseFloat(String(f.translate)));
		expect(shifts[0]).toBeCloseTo(-20, 2);
		expect(frames[0].offset).toBe(0);
		expect(frames[frames.length - 1].offset).toBe(1);
		expect(shifts.every((v, i) => i === 0 || v <= shifts[i - 1])).toBe(true);
	});
});
