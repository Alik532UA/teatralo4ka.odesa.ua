// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
	cloneEndlessBand,
	hasRunningTransition,
	isCosmeticBandMutation,
	isVisualOnlyMutation,
	syncRunwayState
} from './endlessSync';

describe('endlessSync', () => {
	it('розрізняє косметичні, візуально-карусельні та структурні мутації', () => {
		const bar = document.createElement('span');
		bar.className = 'f-dot-progress';
		const track = document.createElement('div');
		track.className = 'focus-track';
		const dotTrack = document.createElement('span');
		dotTrack.className = 'f-dot-track';
		const container = document.createElement('div');

		expect(
			isCosmeticBandMutation({
				type: 'attributes',
				attributeName: 'style',
				target: bar
			} as unknown as MutationRecord)
		).toBe(true);

		expect(
			isVisualOnlyMutation({
				type: 'attributes',
				attributeName: 'style',
				target: track
			} as unknown as MutationRecord)
		).toBe(true);

		expect(
			isVisualOnlyMutation({
				type: 'childList',
				attributeName: null,
				target: dotTrack
			} as unknown as MutationRecord)
		).toBe(true);

		expect(
			isVisualOnlyMutation({
				type: 'childList',
				attributeName: null,
				target: container
			} as unknown as MutationRecord)
		).toBe(false);
	});

	it('знімає дублікати, відкриває reveal img і синхронізує 60fps кадр треку, точок та героя', () => {
		const band = document.createElement('div');
		band.setAttribute('data-endless-band', '');
		band.innerHTML = `
			<section id="hero" data-testid="hero-section">
				<img src="/hero/1.jpg" class="hero__image active" />
				<img src="/hero/2.jpg" class="hero__image" />
			</section>
			<section id="news-section" data-testid="news-section" tabindex="0">
				<div class="focus-track" style="transform: translateX(-500px)">
					<a class="focus-card is-active"></a>
					<a class="focus-card"></a>
				</div>
				<div class="focus-dots">
					<button class="f-dot active"><span class="f-dot-track"><span class="f-dot-progress" style="width: 40%;"></span></span></button>
					<button class="f-dot"><span class="f-dot-track"></span></button>
				</div>
				<img src="/news/a.jpg" loading="lazy" data-revealed="" style="opacity: 0; transition: opacity 500ms ease-out" />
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

		const host = document.createElement('div');
		host.appendChild(copy);

		// Симулюємо зміну слайда новин і фото героя без переклонування DOM
		track.getAnimations = () => [];
		track.style.transform = 'translateX(-900px)';
		const cards = band.querySelectorAll('.focus-card');
		cards[0].classList.remove('is-active');
		cards[1].classList.add('is-active');
		const dots = band.querySelectorAll('.f-dot');
		dots[0].classList.remove('active');
		dots[1].classList.add('active');
		const dotTracks = band.querySelectorAll('.f-dot-track');
		dotTracks[1].appendChild(dotTracks[0].firstElementChild!);
		(dotTracks[1].firstElementChild as HTMLElement).style.width = '15%';
		const heroImgs = band.querySelectorAll('.hero__image');
		heroImgs[0].classList.remove('active');
		heroImgs[1].classList.add('active');

		expect(syncRunwayState(band, host)).toBe(true);
		expect((copy.querySelector('.focus-track') as HTMLElement).style.transform).toBe(
			'translateX(-900px)'
		);
		expect(copy.querySelectorAll('.focus-card')[1].classList.contains('is-active')).toBe(true);
		expect(copy.querySelectorAll('.f-dot')[1].classList.contains('active')).toBe(true);
		expect(
			(copy.querySelectorAll('.f-dot-track')[1].firstElementChild as HTMLElement).style.width
		).toBe('15%');
		expect(copy.querySelectorAll('.hero__image')[1].classList.contains('active')).toBe(true);

		const newsImg = copy.querySelector('img[src="/news/a.jpg"]') as HTMLImageElement;
		expect(newsImg.loading).toBe('eager');
		expect(newsImg.style.opacity).toBe('');
		expect(copy.style.top).toBe('-120px');

		vi.restoreAllMocks();
		band.remove();
	});
});
