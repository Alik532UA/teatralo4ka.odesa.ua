/**
 * Наш тултіп замість стандартного браузерного — для КОЖНОГО `title` на сайті.
 *
 * ## Чому один обробник, а не компонент на кожному місці
 *
 * 2026-12-25 автор попросив замінити стандартні тултіпи всюди. Їх було понад
 * двісті п'ятдесят у дев'яноста файлах, і наступна ж кнопка з `title` знову
 * виглядала б чужою. Тому розмітка лишається звичайною (`title="…"`), а вигляд
 * дає цей модуль, увімкнений раз у кореневому макеті.
 *
 * ## Як глушиться стандартний
 *
 * Поки вказівник на елементі, його `title` стає порожнім рядком, а не
 * зникає: без атрибута браузер показав би `title` ПРЕДКА. Текст повертається,
 * щойно вказівник пішов.
 *
 * ## Чого не чіпає
 *
 * `<iframe title>` — це назва кадру для скринрідера, а не підказка. Дотик:
 * стандартного тултіпа там не було, тож і нашого немає.
 */

const ID = 'app-tooltip';
const DELAY_MS = 350;
const GAP = 8;

export function initTooltips(doc: Document = document): () => void {
	const tip = doc.createElement('div');
	// Старий браузер без Popover API лишається зі стандартними підказками.
	if (typeof tip.showPopover !== 'function') return () => {};

	tip.id = ID;
	tip.className = 'app-tooltip';
	tip.setAttribute('role', 'tooltip');
	/*
	 * `popover`, а не `z-index`: верхній шар браузера лежить і над `<dialog>`,
	 * і над повним екраном, де вузол у `body` інакше не видно зовсім.
	 */
	tip.setAttribute('popover', 'manual');
	doc.body.append(tip);

	let active: Element | null = null;
	let text = '';
	let added: string[] = [];
	let timer: ReturnType<typeof setTimeout> | undefined;
	let shown = false;

	function hide() {
		clearTimeout(timer);
		if (shown) tip.hidePopover();
		shown = false;
	}

	function place(el: Element) {
		const view = doc.defaultView!;
		const box = el.getBoundingClientRect();
		const { offsetWidth: w, offsetHeight: h } = tip;
		const left = Math.max(GAP, Math.min(box.left + box.width / 2 - w / 2, view.innerWidth - w - GAP));
		const below = box.bottom + GAP;
		tip.style.left = `${left}px`;
		tip.style.top = `${below + h > view.innerHeight - GAP ? Math.max(GAP, box.top - h - GAP) : below}px`;
	}

	function fill() {
		tip.textContent = text;
		tip.classList.toggle('app-tooltip--long', text.length > 60 || text.includes('\n'));
	}

	/** Підпис змінився під вказівником (кнопка перемкнулася) — беремо новий. */
	const watcher = new MutationObserver(() => {
		if (!active) return;
		const next = active.getAttribute('title');
		if (next === '') return;
		if (next === null) return release();
		text = next;
		active.setAttribute('title', '');
		fill();
		if (shown) place(active);
	});

	function release() {
		hide();
		watcher.disconnect();
		if (!active) return;
		if (active.getAttribute('title') === '') active.setAttribute('title', text);
		for (const name of added) active.removeAttribute(name);
		added = [];
		active = null;
	}

	function take(el: Element) {
		const title = el.getAttribute('title');
		if (!title?.trim() || el.tagName === 'IFRAME') return;
		active = el;
		text = title;
		el.setAttribute('title', '');

		// Значок без тексту називався саме `title` — назва мусить лишитися.
		const named =
			el.hasAttribute('aria-label') ||
			el.hasAttribute('aria-labelledby') ||
			!!el.textContent?.trim() ||
			!!el.querySelector('img[alt]:not([alt=""])');
		if (!named) added.push('aria-label');
		else if (!el.hasAttribute('aria-describedby')) added.push('aria-describedby');
		for (const name of added) el.setAttribute(name, name === 'aria-label' ? title : ID);

		watcher.observe(el, { attributes: true, attributeFilter: ['title'] });
		timer = setTimeout(() => {
			if (!el.isConnected) return;
			fill();
			tip.showPopover();
			shown = true;
			place(el);
		}, DELAY_MS);
	}

	function move(target: EventTarget | null) {
		const el = (target as Element | null)?.closest?.('[title]') ?? null;
		if (el === active) return;
		release();
		if (el) take(el);
	}

	const listeners: [string, (e: Event) => void][] = [
		['pointerover', (e) => (e as PointerEvent).pointerType !== 'touch' && move(e.target)],
		// Вказівник пішов із вікна: `pointerover` деінде вже не прийде.
		['pointerout', (e) => (e as PointerEvent).relatedTarget === null && release()],
		['focusin', (e) => (e.target as Element).matches(':focus-visible') && move(e.target)],
		['focusout', release],
		['pointerdown', hide],
		['scroll', hide],
		['keydown', (e) => ['Escape', 'Enter', ' '].includes((e as KeyboardEvent).key) && hide()]
	];
	for (const [type, fn] of listeners) doc.addEventListener(type, fn, true);

	return () => {
		release();
		for (const [type, fn] of listeners) doc.removeEventListener(type, fn, true);
		tip.remove();
	};
}
