/**
 * Адаптивний розрахунок шахової сітки років випуску/вступу без вертикального скролу.
 */
export function computeYearGridLayout(
	count: number,
	containerWidth: number,
	availableHeight: number
): { cols: number; fontPx: number; padY: number; gapPx: number } {
	if (count <= 0 || containerWidth <= 0 || availableHeight <= 0) {
		return { cols: 6, fontPx: 20, padY: 12, gapPx: 8 };
	}
	const gapPx = Math.max(8, Math.min(18, Math.floor(availableHeight / 38)));
	const minCellW = 68;
	const maxCols = Math.max(3, Math.floor((containerWidth + gapPx) / (minCellW + gapPx)));

	let best = { cols: maxCols, fontPx: 14, padY: 6, score: 0 };
	for (let cols = 4; cols <= maxCols; cols++) {
		const rowSizes = computeStaggeredRowSizes(count, cols);
		const rows = rowSizes.length;
		const cellW = (containerWidth - gapPx * (cols - 1)) / cols;
		const cellH = (availableHeight - gapPx * (rows - 1)) / rows;
		if (cellH < 28) continue;
		const usableH = Math.min(cellH, 136);
		const fontPx = Math.floor(Math.max(13, Math.min(40, usableH * 0.42, cellW * 0.27)));
		const padY = Math.floor(Math.max(4, Math.min(36, (usableH - fontPx * 1.2 - 2) / 2)));
		const fillRatio = count / (rows * cols);
		const score = fontPx * 14 + usableH * 2 + fillRatio * 20;
		if (score > best.score) {
			best = { cols, fontPx, padY, score };
		}
	}
	return { cols: best.cols, fontPx: best.fontPx, padY: best.padY, gapPx };
}

function computeStaggeredRowSizes(count: number, cols: number): number[] {
	if (count <= 0) return [];
	const safeCols = Math.max(2, cols);
	// Пробуємо 2 варіанти шахівниці: (C, C-1, C...) або (C-1, C, C-1...)
	const tryPattern = (startWithBig: boolean): number[] => {
		const sizes: number[] = [];
		let left = count;
		let idx = 0;
		while (left > 0) {
			const wantBig = startWithBig ? idx % 2 === 0 : idx % 2 === 1;
			const target = wantBig ? safeCols : Math.max(1, safeCols - 1);
			const take = Math.min(left, target);
			sizes.push(take);
			left -= take;
			idx++;
		}
		// Якщо останній рядок вийшов занадто коротким (< safeCols - 2), підрівнюємо з передостаннього
		if (sizes.length >= 2) {
			const last = sizes.length - 1;
			while (sizes[last] < safeCols - 2 && sizes[last - 1] > sizes[last] + 1) {
				sizes[last - 1] -= 1;
				sizes[last] += 1;
			}
		}
		return sizes;
	};

	const a = tryPattern(true);
	const b = tryPattern(false);
	// Обираємо той, у якого менше рядків; за рівності — де останній рядок ближчий до сусіднього
	if (b.length < a.length) return b;
	if (a.length < b.length) return a;
	const tailDiffA = a.length >= 2 ? Math.abs(a[a.length - 1] - a[a.length - 2]) : 0;
	const tailDiffB = b.length >= 2 ? Math.abs(b[b.length - 1] - b[b.length - 2]) : 0;
	return tailDiffB < tailDiffA ? b : a;
}

/**
 * Розбиває список років на рядки шахівницею (±1 елемент між сусідніми рядками).
 */
export function splitYearsIntoRows<T>(items: readonly T[], cols: number): T[][] {
	const sizes = computeStaggeredRowSizes(items.length, cols);
	const rows: T[][] = [];
	let offset = 0;
	for (const size of sizes) {
		rows.push(items.slice(offset, offset + size));
		offset += size;
	}
	return rows;
}
