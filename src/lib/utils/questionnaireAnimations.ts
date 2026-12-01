import { browser } from '$app/environment';
import { syncQuestionnaireFit } from './adaptiveQuestionnaireFit';

export type AmbientStage = 'splash' | 'intro' | 'years' | 'header' | 'ambient' | 'off';

const EASE_OUT_EXPO = 'cubic-bezier(0.22, 1, 0.36, 1)';
const STEP_STAGGER_SELECTORS =
	'.gq__intro, .gq__card > .gq__field, .gq__card > .gq__subblock, .gq__card > .gq__two-col > .gq__subblock, .gq__card > .gq__two-col > .gq__field, .gq__card > .gq__two-col > .gq__col-stack > .gq__subblock, .gq__card > .gq__hero-strip, .gq__card > .gq__callout, .gq__card > .gq__muted';

/**
 * Запускає послідовні етапи заставки (пауза 1 с → рух заголовка → поява років → зсув шапки → 25% фонові елементи).
 */
export function startAmbientSequence(
	onStage: (stage: AmbientStage) => void,
	isStillEligible: () => boolean
): () => void {
	const timers: ReturnType<typeof setTimeout>[] = [];
	const schedule = (delayMs: number, stage: AmbientStage) => {
		const id = setTimeout(() => {
			if (isStillEligible()) onStage(stage);
		}, delayMs);
		timers.push(id);
	};
	onStage('splash');
	schedule(1000, 'intro');
	schedule(1750, 'years');
	schedule(3150, 'header');
	schedule(3850, 'ambient');
	return () => {
		for (const id of timers) clearTimeout(id);
	};
}

/**
 * Перевіряє налаштування користувача щодо зменшення анімацій.
 */
export function prefersReducedMotion(): boolean {
	return (
		browser &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

/**
 * Позиціонує заголовок модального вікна горизонтально по центру шапки під час заставки.
 */
export function syncSplashHeaderTitle(
	headerEl: HTMLElement | null,
	titleWrapEl: HTMLElement | null,
	active: boolean
): void {
	if (!browser || !headerEl || !titleWrapEl) return;
	if (!active) {
		titleWrapEl.style.removeProperty('--fm-title-dx');
		return;
	}
	if (titleWrapEl.style.getPropertyValue('--fm-title-dx')) return;
	const titleEl = titleWrapEl.querySelector('.form-modal__title') as HTMLElement | null;
	if (!titleEl) return;
	const headerRect = headerEl.getBoundingClientRect();
	const titleRect = titleEl.getBoundingClientRect();
	if (headerRect.width <= 0 || titleRect.width <= 0) return;
	const rawDx = headerRect.left + headerRect.width / 2 - (titleRect.left + titleRect.width / 2);
	const minDx = headerRect.left + 8 - titleRect.left;
	const maxDx = headerRect.right - 8 - titleRect.right;
	titleWrapEl.style.setProperty('--fm-title-dx', `${Math.max(minDx, Math.min(rawDx, maxDx))}px`);
}

/**
 * Позиціонує головний заголовок першого кроку у центрі панелі під час заставки.
 */
export function syncSplashIntroPrompt(gqRootEl: HTMLElement | null, active: boolean): void {
	if (!browser || !gqRootEl) return;
	const introEl = gqRootEl.querySelector('.gq__intro') as HTMLElement | null;
	if (!introEl) return;
	if (!active) {
		introEl.style.removeProperty('--gq-intro-dy');
		introEl.style.removeProperty('--gq-intro-scale');
		return;
	}
	if (introEl.style.getPropertyValue('--gq-intro-dy')) return;
	const modalBody = gqRootEl.closest('.form-modal__body') as HTMLElement | null;
	const container = modalBody ?? gqRootEl;
	const containerRect = container.getBoundingClientRect();
	const introRect = introEl.getBoundingClientRect();
	if (containerRect.height <= 0 || introRect.height <= 0) return;
	const effectiveBottom = modalBody ? containerRect.bottom : Math.min(containerRect.bottom, window.innerHeight);
	const targetCenterY = containerRect.top + (effectiveBottom - containerRect.top) * 0.42;
	const dy = Math.max(0, targetCenterY - (introRect.top + introRect.height / 2));
	introEl.style.setProperty('--gq-intro-dy', `${dy}px`);
	introEl.style.setProperty('--gq-intro-scale', containerRect.width >= 480 ? '1.34' : '1.05');
}

const enteringSeqMap = new WeakMap<HTMLElement, number>();

/**
 * Виконує FLIP-переліт вибраного року до герой-блока та почергову появу випускників знизу екрана.
 */
export function animateYearPickAndAvatars(
	root: HTMLElement,
	fromRect: DOMRect | null,
	shouldAnimatePeople: boolean
): void {
	syncQuestionnaireFit(root.closest('.gq'));
	const pendingAnims: Animation[] = [];
	const modalBody = root.closest('.form-modal__body') as HTMLElement | null;

	if (fromRect || shouldAnimatePeople) {
		const seq = (enteringSeqMap.get(root) ?? 0) + 1;
		enteringSeqMap.set(root, seq);
		root.dataset.gqEntering = 'true';
		requestAnimationFrame(() => {
			Promise.allSettled(pendingAnims.map((a) => a.finished)).finally(() => {
				if (enteringSeqMap.get(root) === seq) {
					delete root.dataset.gqEntering;
				}
			});
		});
	}

	if (fromRect) {
		const heroEl = root.querySelector('.gq__hero-year') as HTMLElement | null;
		const stripEl = root.querySelector('.gq__hero-strip') as HTMLElement | null;
		const searchEl = root.querySelector('#gq-person-search') as HTMLElement | null;
		if (heroEl && typeof heroEl.animate === 'function') {
			const toRect = heroEl.getBoundingClientRect();
			if (toRect.width > 0 && toRect.height > 0) {
				const dx = fromRect.left + fromRect.width / 2 - (toRect.left + toRect.width / 2);
				const dy = fromRect.top + fromRect.height / 2 - (toRect.top + toRect.height / 2);
				const sx = fromRect.width / Math.max(1, toRect.width);
				const sy = fromRect.height / Math.max(1, toRect.height);
				const anim = heroEl.animate(
					[
						{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.92 },
						{ transform: 'none', opacity: 1 }
					],
					{ duration: 480, easing: EASE_OUT_EXPO }
				);
				if (anim) pendingAnims.push(anim);
			}
		}
		stripEl?.querySelectorAll<HTMLElement>('.gq__hero-arrow, .gq__hero-side').forEach((el) => {
			const anim = el.animate?.(
				[
					{ opacity: 0.1, transform: 'scale(0.92)' },
					{ opacity: 1, transform: 'none' }
				],
				{ duration: 380, delay: 140, easing: EASE_OUT_EXPO, fill: 'backwards' }
			);
			if (anim) pendingAnims.push(anim);
		});
		const searchAnim = searchEl?.animate?.(
			[
				{ opacity: 0.08, transform: 'translateY(18px)' },
				{ opacity: 1, transform: 'none' }
			],
			{ duration: 400, delay: 110, easing: EASE_OUT_EXPO, fill: 'backwards' }
		);
		if (searchAnim) pendingAnims.push(searchAnim);
	}

	if (!shouldAnimatePeople) return;
	const gridEl = root.querySelector('.gq__people-grid') as HTMLElement | null;
	if (!gridEl) return;
	const gridRect = gridEl.getBoundingClientRect();
	const containerBottom = modalBody
		? modalBody.getBoundingClientRect().bottom
		: window.innerHeight || 800;
	const startY = Math.max(96, Math.min(360, containerBottom - gridRect.top + 32));
	gridEl.querySelectorAll<HTMLElement>('.gq__person-dot').forEach((dot, idx) => {
		const anim = dot.animate?.(
			[
				{ transform: `translateY(${startY}px) scale(0.84)`, opacity: 0.02 },
				{ transform: 'none', opacity: 1 }
			],
			{
				duration: 460,
				delay: (fromRect ? 150 : 60) + Math.min(idx, 24) * 26,
				easing: EASE_OUT_EXPO,
				fill: 'backwards'
			}
		);
		if (anim) pendingAnims.push(anim);
	});
}

/**
 * Почергово виводить дочірні блоки нової вкладки анкети з боку переходу.
 */
export function animateStepChildrenStagger(node: HTMLElement, dir: 1 | -1): void {
	if (!browser || prefersReducedMotion() || typeof node.animate !== 'function') return;
	syncQuestionnaireFit(node.closest('.gq'));
	node.dataset.gqEntering = 'true';
	const pendingAnims: Animation[] = [];
	node.querySelectorAll<HTMLElement>(STEP_STAGGER_SELECTORS).forEach((el, idx) => {
		const anim = el.animate(
			[
				{ transform: `translateX(${dir * (36 + Math.min(idx, 5) * 10)}px)`, opacity: 0.06 },
				{ transform: 'none', opacity: 1 }
			],
			{
				duration: 480,
				delay: 50 + Math.min(idx, 8) * 55,
				easing: EASE_OUT_EXPO,
				fill: 'backwards'
			}
		);
		pendingAnims.push(anim);
	});
	Promise.allSettled(pendingAnims.map((a) => a.finished)).finally(() => {
		delete node.dataset.gqEntering;
	});
}
