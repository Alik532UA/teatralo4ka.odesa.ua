import { prefersReducedMotion } from './questionnaireAnimations';

const fitHandlers = new WeakMap<HTMLElement, () => void>();

/**
 * Синхронно перераховує адаптивний масштаб анкети до першого кадру нового кроку/року.
 */
export function syncQuestionnaireFit(node: HTMLElement | null): void {
	if (node) fitHandlers.get(node)?.();
}

function getActiveStepScope(node: HTMLElement): HTMLElement {
	const activeStep = node.dataset.gqStep;
	if (activeStep) {
		const pane = node.querySelector<HTMLElement>(
			`.gq__step-pane[data-gq-pane-step="${activeStep}"]:not([inert])`
		) ?? node.querySelector<HTMLElement>(`.gq__step-pane[data-gq-pane-step="${activeStep}"]`);
		if (pane) return pane;
	}
	return node.querySelector<HTMLElement>('.gq__step-pane:not([inert])') ?? node;
}

function hideOutgoingPanes(node: HTMLElement): () => void {
	const activeStep = node.dataset.gqStep;
	const saved: Array<[HTMLElement, string]> = [];
	for (const pane of node.querySelectorAll<HTMLElement>('.gq__step-pane')) {
		const isOutgoing =
			pane.hasAttribute('inert') || (Boolean(activeStep) && pane.dataset.gqPaneStep !== activeStep);
		if (isOutgoing) {
			saved.push([pane, pane.style.display]);
			pane.style.display = 'none';
		}
	}
	return () => {
		for (const [pane, prevDisplay] of saved) {
			pane.style.display = prevDisplay;
		}
	};
}

/**
 * Додає тимчасовий пробний елемент «Вокальне», якщо поле року випуску зараз
 * приховує його (рік > 2006), щоб на кроці «Контакти» наперед зарезервувати
 * масштаб `--gq-s` без різкого стрибка при очищенні чи зміні року.
 */
function insertContactsVocalProbe(node: HTMLElement): (() => void) | null {
	const scope = getActiveStepScope(node);
	if (!scope.querySelector('#gq-grad-year')) return null;
	const depts = scope.querySelector('.gq__depts');
	if (!depts || depts.querySelector('[data-testid="gq-dept-vocal-btn"]')) return null;
	const sample = depts.querySelector('.gq__dept-btn');
	if (!sample) return null;

	const probe = sample.cloneNode(true) as HTMLElement;
	probe.classList.remove('is-selected');
	probe.removeAttribute('data-testid');
	probe.setAttribute('aria-hidden', 'true');
	const label = probe.querySelector('span');
	if (label) label.textContent = depts.getAttribute('data-gq-vocal-label') || 'Вокальне (до 2006 року)';
	depts.append(probe);
	return () => probe.remove();
}

/**
 * Адаптивне масштабування контенту всередині модальної анкети:
 * зменшує щільність, коли контент не вміщується у висоту вікна (без скролу),
 * і збільшує інтервали та шрифти, коли знизу лишається зайвий простір.
 *
 * Картки ніколи не стискаються менше за власний вміст (`flex: 1 0 auto`),
 * тож у крайньому разі `.form-modal__body` прокручується без обрізання елементів.
 */
export function attachAdaptiveQuestionnaireFit(
	node: HTMLElement,
	isEnabled: () => boolean
) {
	let rafId = 0;
	let tweenRafId = 0;
	let currentScale = '';

	const stopTween = () => {
		if (tweenRafId) {
			cancelAnimationFrame(tweenRafId);
			tweenRafId = 0;
		}
		delete node.dataset.gqAnimating;
	};

	const reset = () => {
		stopTween();
		currentScale = '';
		node.style.removeProperty('--gq-s');
		delete node.dataset.gqDense;
		delete node.dataset.gqMeasure;
	};

	const applyScale = (val: string) => {
		currentScale = val;
		node.style.setProperty('--gq-s', val);
	};

	const tweenScale = (fromVal: number, toStr: string, duration = 360) => {
		stopTween();
		const toVal = parseFloat(toStr);
		if (
			!Number.isFinite(fromVal) ||
			!Number.isFinite(toVal) ||
			Math.abs(toVal - fromVal) <= 0.004 ||
			prefersReducedMotion()
		) {
			applyScale(toStr);
			return;
		}

		node.dataset.gqAnimating = 'true';
		const start = performance.now();
		const tick = (now: number) => {
			const t = Math.min(1, (now - start) / duration);
			const eased = 1 - Math.pow(1 - t, 3);
			const next = fromVal + (toVal - fromVal) * eased;
			applyScale(next.toFixed(3));
			if (t < 1) {
				tweenRafId = requestAnimationFrame(tick);
			} else {
				tweenRafId = 0;
				applyScale(toStr);
				delete node.dataset.gqAnimating;
			}
		};
		applyScale(fromVal.toFixed(3));
		tweenRafId = requestAnimationFrame(tick);
	};

	const measureOverflow = (modalBody: HTMLElement | null) => {
		if (!modalBody) return node.scrollHeight - (node.parentElement?.clientHeight ?? 0);
		return modalBody.scrollHeight - modalBody.clientHeight;
	};

	const computeTargetScale = (modalBody: HTMLElement | null, availH: number): { scale: string; dense: boolean } => {
		const restoreOutgoing = hideOutgoingPanes(node);
		const removeProbe = insertContactsVocalProbe(node);
		try {
			node.style.setProperty('--gq-s', '1');
			delete node.dataset.gqDense;
			node.dataset.gqMeasure = 'true';
			const padTop = modalBody ? parseFloat(getComputedStyle(modalBody).paddingTop) || 0 : 0;
			const naturalH = node.offsetHeight + padTop;
			delete node.dataset.gqMeasure;

			if (availH <= 0 || naturalH <= 0) return { scale: '1', dense: false };

			const overflow = measureOverflow(modalBody);
			if (overflow > 1) {
				const ratio = Math.max(0.7, Math.min(0.95, (availH / naturalH) * 0.96));
				const candidates = [ratio, 0.88, 0.82, 0.76, 0.7];
				for (const s of candidates) {
					const val = s.toFixed(3);
					node.style.setProperty('--gq-s', val);
					if (measureOverflow(modalBody) <= 1) return { scale: val, dense: false };
				}
				// Досі не вміщується: вмикаємо локальний скрол довгих списків чипів/елементів.
				node.dataset.gqDense = 'true';
				for (const s of [0.88, 0.8, 0.72]) {
					const val = s.toFixed(3);
					node.style.setProperty('--gq-s', val);
					if (measureOverflow(modalBody) <= 1) return { scale: val, dense: true };
				}
				return { scale: '0.720', dense: true };
			}

			const spare = availH - naturalH;
			if (spare > 40) {
				const target = Math.min(1.34, 1 + spare / (availH * 1.35));
				for (let s = target; s >= 1.02; s -= 0.04) {
					const val = s.toFixed(3);
					node.style.setProperty('--gq-s', val);
					if (measureOverflow(modalBody) <= 1) return { scale: val, dense: false };
				}
			}
			return { scale: '1', dense: false };
		} finally {
			delete node.dataset.gqMeasure;
			removeProbe?.();
			restoreOutgoing();
		}
	};

	const fit = (allowGrow = true, animate = false) => {
		const activeStep = node.dataset.gqStep;
		const isBasicsActive =
			activeStep === '1' ||
			(!activeStep && Boolean(getActiveStepScope(node).querySelector('.gq__card--basics')));
		if (!isEnabled() || isBasicsActive) {
			reset();
			return;
		}
		const modalBody = node.closest('.form-modal__body') as HTMLElement | null;
		const host = modalBody ?? node.parentElement;
		if (!host || host.clientHeight <= 0 || host.clientWidth < 640) {
			reset();
			return;
		}

		const prevScale = currentScale;
		const prevScaleNum = parseFloat(prevScale) || 1;
		const prevDense = node.dataset.gqDense === 'true';

		// При внутрішніх змінах на вже відкритій вкладці не «стрибаємо» вгору,
		// доки контент і так поміщається у вікно без переповнення.
		if (!allowGrow && prevScale && measureOverflow(modalBody) <= 2) {
			return;
		}

		stopTween();
		const target = computeTargetScale(modalBody, host.clientHeight);
		mo.takeRecords();

		if (target.dense) node.dataset.gqDense = 'true';
		else delete node.dataset.gqDense;

		if (!animate || !prevScale || prevDense !== target.dense) {
			applyScale(target.scale);
			return;
		}

		tweenScale(prevScaleNum, target.scale);
	};

	const scheduleFit = (allowGrow = true, animate = true) => {
		if (rafId) cancelAnimationFrame(rafId);
		rafId = requestAnimationFrame(() => {
			rafId = 0;
			fit(allowGrow, animate);
		});
	};

	const syncFit = () => fit(true, false);
	fitHandlers.set(node, syncFit);

	const modalBody = node.closest('.form-modal__body');
	let lastBodyW = modalBody ? modalBody.clientWidth : 0;
	let lastBodyH = modalBody ? modalBody.clientHeight : 0;
	const ro = new ResizeObserver(() => {
		if (!modalBody || node.dataset.gqAnimating === 'true') return;
		const w = modalBody.clientWidth;
		const h = modalBody.clientHeight;
		if (Math.abs(w - lastBodyW) <= 1 && Math.abs(h - lastBodyH) <= 1) return;
		lastBodyW = w;
		lastBodyH = h;
		scheduleFit(true, false);
	});
	if (modalBody) ro.observe(modalBody);

	const mo = new MutationObserver((mutations) => {
		const onlyTransient = mutations.every((m) => {
			if (m.type !== 'childList') return true;
			const target = m.target as Element;
			if (target.closest?.('.gq__field-error')) return true;
			const touched = [...m.addedNodes, ...m.removedNodes];
			return (
				touched.length > 0 &&
				touched.every(
					(n) =>
						n instanceof HTMLElement &&
						(n.hasAttribute('inert') ||
							n.classList.contains('gq__field-error') ||
							n.classList.contains('gq__marquee-ph'))
				)
			);
		});
		if (!onlyTransient) scheduleFit(true, true);
	});
	mo.observe(node, { childList: true, subtree: true });

	const onResize = () => scheduleFit(true, false);
	if (typeof window !== 'undefined') window.addEventListener('resize', onResize);

	syncFit();

	return () => {
		if (rafId) cancelAnimationFrame(rafId);
		fitHandlers.delete(node);
		ro.disconnect();
		mo.disconnect();
		if (typeof window !== 'undefined') window.removeEventListener('resize', onResize);
		reset();
	};
}
