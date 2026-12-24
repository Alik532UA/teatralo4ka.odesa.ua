/**
 * `#rgb` / `#rrggbb` → `"r, g, b"` для `rgba()`.
 *
 * Окремим модулем, бо колір потрібен і рушіям на головному потоці
 * (`CanvasEngine`), і господарю зіркового поля, яке малює у фоновому потоці.
 */
export function hexToRgb(hex: string): string {
	if (!hex) return '0, 113, 227';
	let r = 0,
		g = 0,
		b = 0;
	if (hex.length === 4) {
		r = parseInt(hex[1] + hex[1], 16);
		g = parseInt(hex[2] + hex[2], 16);
		b = parseInt(hex[3] + hex[3], 16);
	} else if (hex.length === 7) {
		r = parseInt(hex.substring(1, 3), 16);
		g = parseInt(hex.substring(3, 5), 16);
		b = parseInt(hex.substring(5, 7), 16);
	}
	return `${r}, ${g}, ${b}`;
}
