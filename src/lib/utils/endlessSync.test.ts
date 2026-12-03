// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
	cloneEndlessBand,
	hasRunningTransition,
	isCosmeticBandMutation
} from './endlessSync';

describe('endlessSync', () => {
	it('ігнорує косметичні style-мутації прогрес-бару автопрокрутки', () => {
		const bar = document.createElement('span');
		bar.className = 'f-dot-progress';
		const track = document.createElement('div');
		track.className = 'focus-track';

		expect(
			isCosmeticBandMutation({
				type: 'attributes',
				attributeName: 'style',
				target: bar
			} as unknown as MutationRecord)
		).toBe(true);

		expect(
			isCosmeticBandMutation({
				type: 'attributes',
				attributeName: 'style',
				target: track
			} as unknown as MutationRecord)
		).toBe(false);

		expect(
			isCosmeticBandMutation({
				type: 'childList',
				attributeName: null,
				target: bar
			} as unknown as MutationRecord)
		).toBe(false);
	});

	it('знімає дублікати id/testid/tabindex, відкриває приховані reveal img і фіксує transform у русі', () => {
		const band = document.createElement('div');
		band.setAttribute('data-endless-band', '');
		band.innerHTML = `
			<section id="news-section" data-testid="news-section" tabindex="0">
				<div class="focus-track" style="transform: translateX(-500px)"></div>
				<img src="/news/a.jpg" loading="lazy" data-revealed="" style="opacity: 0; transition: opacity 500ms ease-out" />
				<img src="/hero/slide-2.jpg" class="hero__image" />
			</section>
		`;
		document.body.appendChild(band);

		const track = band.querySelector('.focus-track') as HTMLElement;
		track.getAnimations = () => [{ playState: 'running' } as Animation];
		const origGetComputedStyle = window.getComputedStyle;
		vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
			if (el === track) {
				return { transform: 'matrix(1, 0, 0, 1, -240, 0)' } as CSSStyleDeclaration;
			}
			return origGetComputedStyle(el);
		});

		expect(hasRunningTransition(band)).toBe(true);

		const copy = cloneEndlessBand(band, -120);
		expect(copy.hasAttribute('data-endless-band')).toBe(false);
		expect(copy.querySelector('[id], [data-testid], [tabindex]')).toBeNull();
		expect((copy.querySelector('.focus-track') as HTMLElement).style.transform).toBe(
			'matrix(1, 0, 0, 1, -240, 0)'
		);

		const imgs = copy.querySelectorAll('img');
		expect(imgs[0].loading).toBe('eager');
		expect(imgs[0].hasAttribute('data-revealed')).toBe(true);
		expect(imgs[0].style.opacity).toBe('');
		expect(imgs[0].style.transition).toBe('');
		expect(imgs[1].classList.contains('hero__image')).toBe(true);
		expect(copy.style.position).toBe('absolute');
		expect(copy.style.top).toBe('-120px');

		vi.restoreAllMocks();
		band.remove();
	});
});
