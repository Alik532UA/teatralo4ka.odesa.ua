/**
 * Динамічний підбір розміру круглих аватарок випускників/учнів,
 * щоб список займав наявну площу без зайвого скролу при великій кількості
 * людей і збільшувався, коли є вільне місце.
 */
export function computeAvatarGridSize(
	count: number,
	availWidth: number,
	availHeight: number
): { sizePx: number; gapPx: number; padY: number } {
	if (count <= 0 || availWidth <= 0 || availHeight <= 0) {
		return { sizePx: 52, gapPx: 8, padY: 6 };
	}
	const innerW = Math.max(40, availWidth - 12);
	const minSize = 30;
	const maxSize = availWidth < 640 ? 78 : 88;

	for (let size = maxSize; size >= minSize; size -= 2) {
		const gap = Math.max(4, Math.round(size * 0.14));
		const padY = Math.max(4, Math.round(size * 0.1));
		const cols = Math.max(1, Math.floor((innerW + gap) / (size + gap)));
		const rows = Math.ceil(count / cols);
		const neededH = rows * size + Math.max(0, rows - 1) * gap + padY * 2;
		if (neededH <= availHeight) {
			return { sizePx: size, gapPx: gap, padY };
		}
	}
	return { sizePx: minSize, gapPx: 4, padY: 4 };
}
