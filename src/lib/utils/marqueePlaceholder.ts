/**
 * Автоматичний біжучий рядок для placeholder у полях `.gq__input`,
 * коли текст підказки не вміщується у ширину (чи висоту) поля.
 *
 * Оверлей вставляється як сусідній елемент одразу після `<input>`/`<textarea>`,
 * щоб не ламати прямі CSS-селектори (`.gq__add-row > .gq__input` тощо),
 * і керується станом `:placeholder-shown` та `:focus`.
 */
export function attachMarqueePlaceholders(root: HTMLElement) {
	let rafId = 0;
	let canvasCtx: CanvasRenderingContext2D | null | undefined;
	const overlays = new Map<HTMLElement, HTMLElement>();
	const observed = new WeakSet<HTMLElement>();

	const measureTextWidth = (text: string, cs: CSSStyleDeclaration): number => {
		if (canvasCtx === undefined) {
			const canvas = document.createElement('canvas');
			canvasCtx = canvas.getContext('2d');
		}
		if (canvasCtx) {
			canvasCtx.font = cs.font || `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
			const base = canvasCtx.measureText(text).width;
			const ls = parseFloat(cs.letterSpacing) || 0;
			return base + (ls > 0 ? ls * Math.max(0, text.length - 1) : 0);
		}
		return text.length * ((parseFloat(cs.fontSize) || 14) * 0.56);
	};

	const removeOverlay = (el: HTMLElement) => {
		delete el.dataset.gqMarquee;
		const existing = overlays.get(el);
		if (existing) {
			existing.remove();
			overlays.delete(el);
		}
	};

	const syncInput = (el: HTMLInputElement | HTMLTextAreaElement) => {
		const placeholder = el.getAttribute('placeholder')?.trim() ?? '';
		/* На телефоні рухомий текст лише відволікає — там підказка обрізається трьома крапками. */
		if (!placeholder || root.clientWidth <= 560 || el.clientWidth <= 0 || el.clientHeight <= 0) {
			removeOverlay(el);
			return;
		}

		const cs = getComputedStyle(el);
		const padLeft = parseFloat(cs.paddingLeft) || 0;
		const padRight = parseFloat(cs.paddingRight) || 0;
		const padTop = parseFloat(cs.paddingTop) || 0;
		const padBottom = parseFloat(cs.paddingBottom) || 0;
		const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
		const borderRight = parseFloat(cs.borderRightWidth) || 0;
		const borderTop = parseFloat(cs.borderTopWidth) || 0;
		const borderBottom = parseFloat(cs.borderBottomWidth) || 0;

		const availW = Math.max(0, el.clientWidth - padLeft - padRight);
		const textW = measureTextWidth(placeholder, cs);
		const isTextarea = el instanceof HTMLTextAreaElement;

		let overflows = textW > availW + 2;
		if (isTextarea && overflows) {
			const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 14) * 1.4;
			const availH = Math.max(0, el.clientHeight - padTop - padBottom);
			const linesNeeded = availW > 0 ? Math.ceil(textW / availW) : 99;
			overflows = linesNeeded * lh > availH + 2;
		}

		if (!overflows) {
			removeOverlay(el);
			return;
		}

		el.dataset.gqMarquee = 'true';
		let overlay = overlays.get(el);
		if (!overlay || overlay.previousElementSibling !== el) {
			overlay?.remove();
			overlay = document.createElement('span');
			overlay.className = isTextarea ? 'gq__marquee-ph gq__marquee-ph--textarea' : 'gq__marquee-ph';
			overlay.setAttribute('aria-hidden', 'true');
			el.after(overlay);
			overlays.set(el, overlay);
		}

		if (overlay.dataset.gqText !== placeholder) {
			overlay.dataset.gqText = placeholder;
			overlay.replaceChildren();
			const track = document.createElement('span');
			track.className = 'gq__marquee-track';
			const item1 = document.createElement('span');
			item1.textContent = placeholder;
			const item2 = document.createElement('span');
			item2.textContent = placeholder;
			item2.setAttribute('aria-hidden', 'true');
			track.append(item1, item2);
			overlay.append(track);
		}

		const trackEl = overlay.firstElementChild as HTMLElement | null;
		if (trackEl) {
			const dur = Math.max(5.5, Math.min(18, (textW + 40) / 38));
			trackEl.style.setProperty('--gq-marquee-dur', `${dur.toFixed(1)}s`);
		}

		const op = overlay.offsetParent as HTMLElement | null;
		if (op && op.clientWidth > 0) {
			const er = el.getBoundingClientRect();
			const opr = op.getBoundingClientRect();
			const opCs = getComputedStyle(op);
			const scaleX = op.offsetWidth > 0 ? opr.width / op.offsetWidth : 1;
			const scaleY = op.offsetHeight > 0 ? opr.height / op.offsetHeight : 1;
			const opBorderLeft = parseFloat(opCs.borderLeftWidth) || 0;
			const opBorderTop = parseFloat(opCs.borderTopWidth) || 0;
			overlay.style.left = `${(er.left - opr.left) / scaleX - opBorderLeft + borderLeft}px`;
			overlay.style.top = `${(er.top - opr.top) / scaleY - opBorderTop + borderTop}px`;
			overlay.style.width = `${Math.max(0, er.width / scaleX - borderLeft - borderRight)}px`;
			overlay.style.height = `${Math.max(0, er.height / scaleY - borderTop - borderBottom)}px`;
		} else {
			overlay.style.left = `${el.offsetLeft + borderLeft}px`;
			overlay.style.top = `${el.offsetTop + borderTop}px`;
			overlay.style.width = `${Math.max(0, el.clientWidth)}px`;
			overlay.style.height = `${el.clientHeight}px`;
		}
		overlay.style.paddingLeft = '0px';
		overlay.style.paddingRight = '0px';
		overlay.style.maxWidth = 'none';
		const radius = (prop: string, bx: number) => `${Math.max(0, (parseFloat(prop) || 12) - bx).toFixed(2)}px`;
		overlay.style.borderRadius = [
			radius(cs.borderTopLeftRadius, borderLeft),
			radius(cs.borderTopRightRadius, borderRight),
			radius(cs.borderBottomRightRadius, borderRight),
			radius(cs.borderBottomLeftRadius, borderLeft)
		].join(' ');
		if (isTextarea) overlay.style.paddingTop = `${padTop}px`;
		overlay.style.font = cs.font;
		overlay.style.letterSpacing = cs.letterSpacing;
	};

	const ro = new ResizeObserver(() => schedule());
	ro.observe(root);

	const syncAll = () => {
		const inputs = new Set(
			root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input.gq__input, textarea.gq__input')
		);
		for (const el of overlays.keys()) {
			if (!inputs.has(el as HTMLInputElement | HTMLTextAreaElement) || !el.isConnected) {
				removeOverlay(el);
			}
		}
		for (const el of inputs) {
			if (!observed.has(el)) {
				observed.add(el);
				ro.observe(el);
			}
			syncInput(el);
		}
	};

	const schedule = () => {
		if (rafId) cancelAnimationFrame(rafId);
		rafId = requestAnimationFrame(() => {
			rafId = 0;
			syncAll();
		});
	};

	schedule();

	const mo = new MutationObserver(schedule);
	mo.observe(root, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ['placeholder', 'class', 'disabled']
	});

	root.addEventListener('transitionend', schedule);
	root.addEventListener('focusout', schedule);

	if (typeof window !== 'undefined') window.addEventListener('resize', schedule);

	return () => {
		if (rafId) cancelAnimationFrame(rafId);
		mo.disconnect();
		ro.disconnect();
		root.removeEventListener('transitionend', schedule);
		root.removeEventListener('focusout', schedule);
		if (typeof window !== 'undefined') window.removeEventListener('resize', schedule);
		for (const el of [...overlays.keys()]) removeOverlay(el);
	};
}
