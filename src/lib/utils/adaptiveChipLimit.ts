/**
 * Адаптивне обмеження кількості підказок-чипів на вузькому екрані (без внутрішнього скролу):
 * показує рівно стільки рядків чипів, скільки вміщується в екран без зайвої прокрутки,
 * і знімає обмеження, коли користувач шукає за запитом або екран широкий.
 */
export function attachAdaptiveChipLimit(node: HTMLElement, hasQuery: boolean) {
	let rafId = 0;

	const setHidden = (el: HTMLElement, hidden: boolean) => {
		if (hidden) {
			if (el.dataset.gqChipHidden !== 'true') el.dataset.gqChipHidden = 'true';
		} else if ('gqChipHidden' in el.dataset) {
			delete el.dataset.gqChipHidden;
		}
	};

	const showAll = () => {
		for (const child of node.children) {
			if (child instanceof HTMLElement) setHidden(child, false);
		}
	};

	const computeBudgetPx = (gq: HTMLElement, card: HTMLElement): number => {
		const modalBody = gq.closest('.form-modal__body') as HTMLElement | null;
		const availH = modalBody
			? modalBody.clientHeight
			: Math.max(320, window.innerHeight - 130);
		const isFullMode = gq.classList.contains('gq--full');
		const chipContainers = [...card.querySelectorAll<HTMLElement>('.gq__chips--compact')];
		const count = Math.max(1, chipContainers.length);

		if (isFullMode) {
			// У режимі «Усі поля» компактно обмежуємо кожен блок чипів за висотою екрана.
			return Math.max(40, Math.min(115, Math.round(availH * 0.13)));
		}

		// Вимірюємо природну висоту кроку без розтягування `min-height: 100%` і без чипів.
		gq.dataset.gqMeasure = 'true';
		const naturalH = gq.getBoundingClientRect().height;
		const chipsSum = chipContainers.reduce((acc, el) => acc + el.getBoundingClientRect().height, 0);
		delete gq.dataset.gqMeasure;

		const otherH = Math.max(0, naturalH - chipsSum);
		const freeH = availH - otherH - 8;
		return Math.max(40, Math.floor(freeH / count));
	};

	const update = () => {
		if (hasQuery || node.classList.contains('gq__chips--avatar-rail')) {
			showAll();
			return;
		}
		const gq = node.closest('.gq') as HTMLElement | null;
		const card = node.closest('.gq__card') as HTMLElement | null;
		if (!gq || !card || gq.clientWidth >= 720) {
			showAll();
			return;
		}

		const children = [...node.children].filter((c): c is HTMLElement => c instanceof HTMLElement);
		if (children.length === 0) return;

		// Спершу показуємо всі, щоб виміряти реальні координати рядків.
		showAll();
		const budget = computeBudgetPx(gq, card);
		const containerTop = node.getBoundingClientRect().top;
		const firstRowTop = children[0].getBoundingClientRect().top;

		for (const child of children) {
			const rect = child.getBoundingClientRect();
			const isFirstRow = Math.abs(rect.top - firstRowTop) <= 4;
			const fits = rect.bottom - containerTop <= budget + 2;
			setHidden(child, !isFirstRow && !fits);
		}
	};

	const schedule = () => {
		if (rafId) cancelAnimationFrame(rafId);
		rafId = requestAnimationFrame(() => {
			rafId = 0;
			update();
		});
	};

	schedule();

	const mo = new MutationObserver(schedule);
	mo.observe(node, { childList: true });

	const modalBody = node.closest('.form-modal__body');
	const ro = new ResizeObserver(schedule);
	if (modalBody) ro.observe(modalBody);

	if (typeof window !== 'undefined') window.addEventListener('resize', schedule);

	return () => {
		if (rafId) cancelAnimationFrame(rafId);
		mo.disconnect();
		ro.disconnect();
		if (typeof window !== 'undefined') window.removeEventListener('resize', schedule);
		showAll();
	};
}
