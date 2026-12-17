import { ensureFontsReady } from '#lib/utils/fonts';
import { POSTER_THEMES, DEFAULT_POSTER_THEME, type PosterId } from '#lib/data/posters';

export type PosterExportFormat = 'pdf' | 'png' | 'jpg' | 'webp';

export interface PosterExportOptions {
	posterId?: PosterId | string;
	themeId?: string;
	filename?: string;
	pixelRatio?: number;
}

/**
 * Чекає завантаження та декодування всіх `<img>` усередині кореня перед друком або експортом.
 */
export async function waitForImages(root: HTMLElement | null): Promise<void> {
	if (!root) return;
	const images = Array.from(root.querySelectorAll('img'));
	await Promise.all(
		images.map(async (img) => {
			if (!img.complete || img.naturalWidth === 0) {
				await new Promise<void>((resolve) => {
					const done = () => {
						img.removeEventListener('load', done);
						img.removeEventListener('error', done);
						resolve();
					};
					img.addEventListener('load', done, { once: true });
					img.addEventListener('error', done, { once: true });
				});
			}
			if (typeof img.decode === 'function') {
				await img.decode().catch(() => {});
			}
		})
	);
}

/**
 * Отримує колір тла для обраної теми та постера, щоб уникнути
 * появи чорних пікселів у JPG при прозорості.
 */
export function getPosterBackgroundColor(themeId: string = DEFAULT_POSTER_THEME): string {
	const found = POSTER_THEMES.find((t) => t.id === themeId);
	if (found && !found.color.includes('gradient')) {
		return found.color;
	}
	if (themeId === 'uart-dark' || themeId === 'theatre-dark') return '#171118';
	if (themeId === 'uart-black') return '#000000';
	if (themeId === 'uart-light' || themeId === 'paper-white' || themeId === 'galaxy-print-light') return '#ffffff';
	if (themeId === 'warm-cream') return '#fffbeb';
	if (themeId === 'theatre-gold') return '#fef08a';
	if (themeId === 'galaxy-space') return '#0c122c';
	if (themeId === 'galaxy-gold') return '#171103';
	return '#ffed00'; // Фірмовий жовтий за замовчуванням
}

/**
 * Ініціює завантаження Blob у браузері
 */
function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
	setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const CALENDAR_BADGE_SPRITES: Record<
	string,
	{ src: string; top: string; left: string; width: string; height: string; radius?: string }
> = {
	'badge-flag': {
		src: '/calendar/badge-flag-ua.svg',
		top: '-8%',
		left: '-8%',
		width: '116%',
		height: '116%',
		radius: '12px'
	},
	'badge-autumn': {
		src: '/calendar/badge-leaf-autumn.svg',
		top: '-10%',
		left: '-12%',
		width: '124%',
		height: '120%'
	},
	'badge-winter': {
		src: '/calendar/badge-snowflake-winter.svg',
		top: '-12%',
		left: '-12%',
		width: '124%',
		height: '124%'
	},
	'badge-spring': {
		src: '/calendar/badge-leaf-spring.svg',
		top: '-18%',
		left: '-22%',
		width: '144%',
		height: '136%'
	}
};

/**
 * Готує позаекранний клон календарного/табличного плаката фіксованої ширини A4 (1400 px),
 * щоб експорт зберігав альбомну верстку навіть на мобільному, мав рівні краї без тіні
 * та вбудовував фонове зображення і значки свят/канікул реальними `<img>` замість `::before`.
 */
function stageCalendarPosterClone(posterEl: HTMLElement): {
	targetEl: HTMLElement;
	cleanup: () => void;
} {
	const computed = getComputedStyle(posterEl);
	const bgUrl = computed.getPropertyValue('--poster-bg').trim().match(/url\((['"]?)(.+?)\1\)/)?.[2] ?? '';
	const blurCss = computed.getPropertyValue('--poster-blur').trim() || '4px';
	const frameEl = posterEl.closest<HTMLElement>('.poster-frame') || posterEl;

	const host = document.createElement('div');
	host.style.cssText =
		'position:fixed;left:-10000px;top:0;width:1400px;pointer-events:none;z-index:-1;';
	host.setAttribute('aria-hidden', 'true');

	const clonedFrame = frameEl.cloneNode(true) as HTMLElement;
	clonedFrame.style.width = '1400px';
	clonedFrame.style.maxWidth = 'none';
	host.appendChild(clonedFrame);
	document.body.appendChild(host);

	const clonedPoster =
		clonedFrame.classList.contains('calendar-poster') ||
		clonedFrame.classList.contains('grading-poster')
			? clonedFrame
			: clonedFrame.querySelector<HTMLElement>('.calendar-poster, .grading-poster') ?? clonedFrame;

	clonedPoster.style.border = 'none';
	clonedPoster.style.borderRadius = '0';
	clonedPoster.style.boxShadow = 'none';

	const clonedBgLayer = clonedPoster.querySelector<HTMLElement>('.poster-bg-layer');
	if (clonedBgLayer && bgUrl) {
		clonedBgLayer.className = '';
		clonedBgLayer.style.cssText =
			'position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none;background:#8bc5ff;';
		const bgImg = document.createElement('img');
		bgImg.src = bgUrl;
		bgImg.alt = '';
		bgImg.style.cssText = `position:absolute;inset:-24px;width:calc(100% + 48px);height:calc(100% + 48px);object-fit:cover;transform:scale(1.06);filter:blur(${blurCss});`;
		clonedBgLayer.appendChild(bgImg);
	}

	for (const [cls, sprite] of Object.entries(CALENDAR_BADGE_SPRITES)) {
		for (const cell of clonedPoster.querySelectorAll<HTMLElement>(`.${cls}`)) {
			const badgeImg = document.createElement('img');
			badgeImg.src = sprite.src;
			badgeImg.alt = '';
			badgeImg.style.cssText = `position:absolute;top:${sprite.top};left:${sprite.left};width:${sprite.width};height:${sprite.height};object-fit:contain;pointer-events:none;z-index:0;${sprite.radius ? `border-radius:${sprite.radius};` : ''}`;
			cell.prepend(badgeImg);
		}
	}

	const title = clonedPoster.querySelector<HTMLElement>('.header-main-title');
	const sub = clonedPoster.querySelector<HTMLElement>('.header-sub-title');
	if (title && sub) {
		title.style.letterSpacing = '0px';
		sub.style.letterSpacing = '0px';
		const diff = sub.getBoundingClientRect().width - title.getBoundingClientRect().width;
		if (diff > 0.5) {
			const chars = (title.textContent ?? '').length;
			if (chars > 1) title.style.letterSpacing = `${diff / (chars - 1)}px`;
		} else if (diff < -0.5) {
			const chars = (sub.textContent ?? '').length;
			if (chars > 1) sub.style.letterSpacing = `${-diff / (chars - 1)}px`;
		}
	}

	return {
		targetEl: clonedPoster,
		cleanup: () => host.remove()
	};
}

/**
 * Експортує DOM-вузол постера у растровий формат (PNG, JPG, WebP)
 * із високою роздільною здатністю (pixelRatio = 2.5).
 */
export async function exportPosterAsImage(
	containerEl: HTMLElement,
	format: 'png' | 'jpg' | 'webp',
	options: PosterExportOptions = {}
): Promise<void> {
	await ensureFontsReady();

	// Знаходимо власне вузол постера
	const posterEl =
		containerEl.querySelector<HTMLElement>(
			'.anniversary-poster, .digital-poster, .dance-poster, .poetry-poster, .galaxy-award-card, .booklet-sheet, .tickets-a4-sheet, .a1-sheet, .a1-poster, .calendar-poster, .grading-poster, article'
		) ||
		(containerEl.firstElementChild as HTMLElement) ||
		containerEl;

	const isCalendarPoster =
		posterEl.classList.contains('calendar-poster') ||
		posterEl.classList.contains('grading-poster');

	const staged = isCalendarPoster ? stageCalendarPosterClone(posterEl) : null;
	const targetEl = staged?.targetEl ?? posterEl;

	try {
		await waitForImages(targetEl);

		const { toCanvas } = await import('html-to-image');

		const pixelRatio = options.pixelRatio ?? 2.5;
		const bgColor = isCalendarPoster ? '#ffffff' : getPosterBackgroundColor(options.themeId);

		// Рендеримо в canvas
		const canvas = await toCanvas(targetEl, {
			pixelRatio,
			backgroundColor: format === 'jpg' ? bgColor : undefined,
			cacheBust: true,
			style: {
				transform: 'none',
				margin: '0'
			}
		});

		const posterId = options.posterId || 'poster';
		const ext = format === 'jpg' ? 'jpg' : format;
		const filename = options.filename || `teatralo4ka-${posterId}.${ext}`;

		if (format === 'jpg') {
			// Для JPG створюємо новий canvas із гарантовано непрозорим тлом
			const jpgCanvas = document.createElement('canvas');
			jpgCanvas.width = canvas.width;
			jpgCanvas.height = canvas.height;
			const ctx = jpgCanvas.getContext('2d');
			if (ctx) {
				ctx.fillStyle = bgColor;
				ctx.fillRect(0, 0, jpgCanvas.width, jpgCanvas.height);
				ctx.drawImage(canvas, 0, 0);
			}
			const finalCanvas = ctx ? jpgCanvas : canvas;
			const blob = await new Promise<Blob | null>((resolve) =>
				finalCanvas.toBlob(resolve, 'image/jpeg', 0.95)
			);
			if (blob) {
				downloadBlob(blob, filename);
			}
		} else if (format === 'webp') {
			const blob = await new Promise<Blob | null>((resolve) =>
				canvas.toBlob(resolve, 'image/webp', 0.95)
			);
			if (blob) {
				downloadBlob(blob, filename);
			}
		} else {
			// PNG
			const blob = await new Promise<Blob | null>((resolve) =>
				canvas.toBlob(resolve, 'image/png')
			);
			if (blob) {
				downloadBlob(blob, filename);
			}
		}
	} finally {
		staged?.cleanup();
	}
}
