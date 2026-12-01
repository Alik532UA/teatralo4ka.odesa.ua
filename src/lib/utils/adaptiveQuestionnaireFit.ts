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

	const reset = () => {
		node.style.removeProperty('--gq-s');
		delete node.dataset.gqDense;
		delete node.dataset.gqMeasure;
	};

	const measureOverflow = (modalBody: HTMLElement | null) => {
		if (!modalBody) return node.scrollHeight - (node.parentElement?.clientHeight ?? 0);
		return modalBody.scrollHeight - modalBody.clientHeight;
	};

	const fit = () => {
		if (!isEnabled() || node.querySelector('.gq__years-rows')) {
			reset();
			return;
		}
		const modalBody = node.closest('.form-modal__body') as HTMLElement | null;
		const host = modalBody ?? node.parentElement;
		if (!host || host.clientHeight <= 0 || host.clientWidth < 640) {
			reset();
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
				node.style.setProperty('--gq-s', s.toFixed(3));
				if (measureOverflow(modalBody) <= 1) return;
			}
			// Досі не вміщується: вмикаємо локальний скрол довгих списків чипів/елементів.
			node.dataset.gqDense = 'true';
			for (const s of [0.88, 0.8, 0.72]) {
				node.style.setProperty('--gq-s', s.toFixed(3));
				if (measureOverflow(modalBody) <= 1) return;
			}
			return;
		}

		const spare = availH - naturalH;
		if (spare > 40) {
			const target = Math.min(1.34, 1 + spare / (availH * 1.35));
			for (let s = target; s >= 1.02; s -= 0.04) {
				node.style.setProperty('--gq-s', s.toFixed(3));
				if (measureOverflow(modalBody) <= 1) return;
			}
			node.style.setProperty('--gq-s', '1');
		}
	};

	const scheduleFit = () => {
		if (rafId) cancelAnimationFrame(rafId);
		rafId = requestAnimationFrame(() => {
			rafId = 0;
			fit();
		});
	};

	scheduleFit();

	const ro = new ResizeObserver(scheduleFit);
	const modalBody = node.closest('.form-modal__body');
	if (modalBody) ro.observe(modalBody);

	const mo = new MutationObserver(scheduleFit);
	mo.observe(node, { childList: true, subtree: true });

	if (typeof window !== 'undefined') window.addEventListener('resize', scheduleFit);

	return {
		update: scheduleFit,
		destroy() {
			if (rafId) cancelAnimationFrame(rafId);
			ro.disconnect();
			mo.disconnect();
			if (typeof window !== 'undefined') window.removeEventListener('resize', scheduleFit);
			reset();
		}
	};
}
