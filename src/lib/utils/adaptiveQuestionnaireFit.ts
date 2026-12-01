const fitHandlers = new WeakMap<HTMLElement, () => void>();

/**
 * Синхронно перераховує адаптивний масштаб анкети до першого кадру нового кроку/року.
 */
export function syncQuestionnaireFit(node: HTMLElement | null): void {
	if (node) fitHandlers.get(node)?.();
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
	let currentScale = '';

	const reset = () => {
		currentScale = '';
		node.style.removeProperty('--gq-s');
		delete node.dataset.gqDense;
		delete node.dataset.gqMeasure;
	};

	const applyScale = (val: string) => {
		currentScale = val;
		node.style.setProperty('--gq-s', val);
	};

	const measureOverflow = (modalBody: HTMLElement | null) => {
		if (!modalBody) return node.scrollHeight - (node.parentElement?.clientHeight ?? 0);
		return modalBody.scrollHeight - modalBody.clientHeight;
	};

	const fit = (allowGrow = true) => {
		if (!isEnabled() || node.querySelector('.gq__card--basics')) {
			reset();
			return;
		}
		const modalBody = node.closest('.form-modal__body') as HTMLElement | null;
		const host = modalBody ?? node.parentElement;
		if (!host || host.clientHeight <= 0 || host.clientWidth < 640) {
			reset();
			return;
		}

		// При внутрішніх змінах на вже відкритій вкладці не «стрибаємо» вгору,
		// доки контент і так поміщається у вікно без переповнення.
		if (!allowGrow && currentScale && measureOverflow(modalBody) <= 2) {
			return;
		}

		// Вимірюємо природну нерозтягнуту висоту контенту при базовому масштабі 1.
		node.style.setProperty('--gq-s', '1');
		delete node.dataset.gqDense;
		node.dataset.gqMeasure = 'true';
		const padTop = modalBody ? parseFloat(getComputedStyle(modalBody).paddingTop) || 0 : 0;
		const naturalH = node.getBoundingClientRect().height + padTop;
		delete node.dataset.gqMeasure;

		const availH = host.clientHeight;
		if (availH <= 0 || naturalH <= 0) return;

		const overflow = measureOverflow(modalBody);
		if (overflow > 1) {
			const ratio = Math.max(0.7, Math.min(0.95, (availH / naturalH) * 0.96));
			const candidates = [ratio, 0.88, 0.82, 0.76, 0.7];
			for (const s of candidates) {
				applyScale(s.toFixed(3));
				if (measureOverflow(modalBody) <= 1) return;
			}
			// Досі не вміщується: вмикаємо локальний скрол довгих списків чипів/елементів.
			node.dataset.gqDense = 'true';
			for (const s of [0.88, 0.8, 0.72]) {
				applyScale(s.toFixed(3));
				if (measureOverflow(modalBody) <= 1) return;
			}
			return;
		}

		const spare = availH - naturalH;
		if (spare > 40) {
			const target = Math.min(1.34, 1 + spare / (availH * 1.35));
			for (let s = target; s >= 1.02; s -= 0.04) {
				applyScale(s.toFixed(3));
				if (measureOverflow(modalBody) <= 1) return;
			}
			applyScale('1');
		} else {
			applyScale('1');
		}
	};

	const scheduleFit = (allowGrow = true) => {
		if (rafId) cancelAnimationFrame(rafId);
		rafId = requestAnimationFrame(() => {
			rafId = 0;
			fit(allowGrow);
		});
	};

	const syncFit = () => fit(true);
	fitHandlers.set(node, syncFit);
	syncFit();

	const modalBody = node.closest('.form-modal__body');
	let lastBodyW = modalBody ? modalBody.clientWidth : 0;
	let lastBodyH = modalBody ? modalBody.clientHeight : 0;
	const ro = new ResizeObserver(() => {
		if (!modalBody) return;
		const w = modalBody.clientWidth;
		const h = modalBody.clientHeight;
		if (Math.abs(w - lastBodyW) <= 1 && Math.abs(h - lastBodyH) <= 1) return;
		lastBodyW = w;
		lastBodyH = h;
		scheduleFit(true);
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
						(n.hasAttribute('inert') || n.classList.contains('gq__field-error'))
				)
			);
		});
		if (!onlyTransient) scheduleFit(false);
	});
	mo.observe(node, { childList: true, subtree: true });

	const onResize = () => scheduleFit(true);
	if (typeof window !== 'undefined') window.addEventListener('resize', onResize);

	return {
		update: syncFit,
		destroy() {
			if (rafId) cancelAnimationFrame(rafId);
			fitHandlers.delete(node);
			ro.disconnect();
			mo.disconnect();
			if (typeof window !== 'undefined') window.removeEventListener('resize', onResize);
			reset();
		}
	};
}
