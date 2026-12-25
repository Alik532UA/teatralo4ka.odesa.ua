/**
 * Приєднання `{@attach evenRows}`: коли вміст контейнера переноситься, ряди
 * виходять рівними (`balancedRows`), а не «повні й один наприкінці».
 *
 * Сітка й набір однакових за шириною елементів дістають точне «±1». Кнопки з
 * підписами різної ширини вирівняти поштучно не вийде, тому контейнер
 * звужується, доки рядів не стає більше: це найрівніше, що дає їхня ширина.
 */
import { balancedRows } from './balancedRows';

/** Довші набори гортають, і неповний ряд у них природний. */
const LIMIT = 48;

const shown = (node: HTMLElement) =>
	([...node.children] as HTMLElement[]).filter((item) => {
		const { display, position } = getComputedStyle(item);
		return display !== 'none' && position !== 'absolute' && position !== 'fixed';
	});

/** Скільки елементів у кожному ряду просто зараз. */
function rowsOf(items: HTMLElement[]): number[] {
	const rows: { bottom: number; count: number }[] = [];
	for (const item of items) {
		const { top, bottom } = item.getBoundingClientRect();
		const row = rows.at(-1);
		if (row && top < row.bottom - 4) {
			row.count++;
			row.bottom = Math.max(row.bottom, bottom);
		} else rows.push({ bottom, count: 1 });
	}
	return rows.map((row) => row.count);
}

function startRows(items: HTMLElement[], perRow: number) {
	for (const row of balancedRows(items, perRow)) row[0].style.gridColumnStart = '1';
}

export function evenRows(node: HTMLElement) {
	function reset() {
		node.style.display = node.style.gridTemplateColumns = '';
		node.style.maxWidth = node.style.marginInline = '';
		for (const item of node.children) (item as HTMLElement).style.gridColumnStart = '';
	}

	/**
	 * Заміри йдуть одразу за зміною ширини. «Менше руху» дає кожному елементу
	 * мікроперехід, і без вимкнення вони читали б іще стару розкладку.
	 */
	function layout() {
		node.style.setProperty('transition', 'none', 'important');
		arrange();
		node.style.removeProperty('transition');
	}

	function arrange() {
		reset();
		const items = shown(node);
		if (items.length < 3 || items.length > LIMIT || !node.clientWidth) return;
		const style = getComputedStyle(node);

		if (style.display.includes('grid')) {
			const columns = style.gridTemplateColumns.split(' ').length;
			if (style.gridAutoFlow.startsWith('row') && items.length > columns) startRows(items, columns);
			return;
		}
		if (!style.display.includes('flex') || style.flexWrap === 'nowrap') return;

		const rows = rowsOf(items);
		if (rows.length < 2 || Math.max(...rows) - Math.min(...rows) < 2) return;
		const widths = items.map((item) => item.getBoundingClientRect().width);
		const widest = Math.max(...widths);

		if (widest - Math.min(...widths) <= 2) {
			const perRow = Math.max(...rows);
			node.style.display = 'grid';
			node.style.gridTemplateColumns = `repeat(${balancedRows(items, perRow).at(-1)?.length}, ${widest}px)`;
			startRows(items, perRow);
			return;
		}
		if (style.justifyContent === 'center') node.style.marginInline = 'auto';
		let low = widest;
		let high = node.getBoundingClientRect().width;
		while (high - low > 2) {
			const middle = (low + high) / 2;
			node.style.maxWidth = `${middle}px`;
			if (rowsOf(items).length > rows.length) low = middle;
			else high = middle;
		}
		node.style.maxWidth = `${Math.ceil(high)}px`;
	}

	// Ширину диктує батько: власні розміри тут міняються самим вирівнюванням.
	let width = -1;
	const resize = new ResizeObserver(([entry]) => {
		if (Math.abs(entry.contentRect.width - width) < 1) return;
		width = entry.contentRect.width;
		layout();
	});
	resize.observe(node.parentElement ?? node);
	const changes = new MutationObserver(layout);
	changes.observe(node, { childList: true });
	void document.fonts.ready.then(layout);

	return () => {
		resize.disconnect();
		changes.disconnect();
		reset();
	};
}
