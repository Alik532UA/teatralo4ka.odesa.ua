/**
 * Господар зіркового поля: віддає канвас фоновому потоку й переказує йому все,
 * чого той сам не бачить, — курсор, розмір, видимість вкладки.
 *
 * ## Чому поле малюється НЕ на головному потоці
 *
 * Заміряно 2026-12-24: поки на головному потоці крутиться хоч один цикл
 * `requestAnimationFrame` (навіть порожній), Chromium щокадру заново
 * перераховує стилі ВСІХ елементів із CSS- чи WAAPI-анімацією. У галактиці їх
 * 518, і на це йшло 60–75 % головного потоку потужного комп'ютера, а на
 * слабкому пристрої кадри падали. Цикл у фоновому потоці такого не робить.
 *
 * Звідси правило для всієї сторінки галактики: постійних `rAF` на головному
 * потоці тут не буває. Стежить `e2e/galaxy-idle-frames.spec.ts`.
 *
 * ## Запасний шлях
 *
 * Канвас віддається потоку лише ПІСЛЯ того, як той відповів `ready`: віддати
 * його можна один раз, і повернути для малювання на місці вже не вийшло б. Не
 * відповів або не вміє — малює звичайний `StarfieldEngine`.
 */
import StarfieldWorker from './starfield.worker?worker';
import { StarfieldEngine } from './StarfieldEngine';
import { hexToRgb } from './hexToRgb';

export type StarfieldMessage =
	| {
			type: 'init';
			canvas: OffscreenCanvas;
			width: number;
			height: number;
			dpr: number;
			primary: string;
			reducedMotion: boolean;
			active: boolean;
			hidden: boolean;
	  }
	| { type: 'resize'; width: number; height: number; dpr: number }
	| { type: 'pointer'; x: number; y: number }
	| { type: 'leave' }
	| { type: 'color'; primary: string }
	| { type: 'active'; active: boolean }
	| { type: 'hidden'; hidden: boolean };

export type StarfieldReply = 'ready' | 'unsupported';

export interface StarfieldHandle {
	setActive(active: boolean): void;
	setColor(color: string): void;
	destroy(): void;
}

const primaryOf = (color: string) => `rgba(${hexToRgb(color)}, `;

export function mountStarfield(
	canvas: HTMLCanvasElement,
	initialColor: string,
	initialActive: boolean
): StarfieldHandle {
	let color = initialColor;
	let active = initialActive;
	let worker: Worker | null = null;
	let engine: StarfieldEngine | null = null;
	let detach: (() => void) | null = null;

	const fallback = () => {
		worker?.terminate();
		worker = null;
		engine = new StarfieldEngine('dark', color);
		engine.mount(canvas);
		engine.setActive(active);
	};

	const post = (message: StarfieldMessage, transfer: Transferable[] = []) =>
		worker?.postMessage(message, transfer);

	const connect = () => {
		const dpr = () => Math.min(window.devicePixelRatio || 1, 2);
		let lastWidth = canvas.clientWidth;
		let rect: DOMRect | null = null;
		const offscreen = canvas.transferControlToOffscreen();
		post(
			{
				type: 'init',
				canvas: offscreen,
				width: canvas.clientWidth,
				height: canvas.clientHeight,
				dpr: dpr(),
				primary: primaryOf(color),
				reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
				active,
				hidden: document.hidden
			},
			[offscreen]
		);

		const onMove = (e: PointerEvent) => {
			rect ??= canvas.getBoundingClientRect();
			post({ type: 'pointer', x: e.clientX - rect.left, y: e.clientY - rect.top });
		};
		const onLeave = () => post({ type: 'leave' });
		const onResize = () => {
			rect = null;
			// Лише зміна ШИРИНИ: на мобільних згортання панелі браузера міняє
			// висоту постійно, і перебудовувати поле на кожній прокрутці нема чого.
			if (canvas.clientWidth === lastWidth) return;
			lastWidth = canvas.clientWidth;
			post({ type: 'resize', width: lastWidth, height: canvas.clientHeight, dpr: dpr() });
		};
		const onVisibility = () => post({ type: 'hidden', hidden: document.hidden });

		window.addEventListener('pointermove', onMove, { passive: true });
		window.addEventListener('pointerleave', onLeave, { passive: true });
		window.addEventListener('resize', onResize);
		document.addEventListener('visibilitychange', onVisibility);
		detach = () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerleave', onLeave);
			window.removeEventListener('resize', onResize);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	};

	if (typeof canvas.transferControlToOffscreen === 'function' && typeof Worker === 'function') {
		worker = new StarfieldWorker();
		worker.onmessage = ({ data }: MessageEvent<StarfieldReply>) => {
			if (data === 'ready') connect();
			else fallback();
		};
		// Потік не завантажився (мережа, політика безпеки) — до `connect` канвас
		// ще наш, тож малюємо тут.
		worker.onerror = () => {
			if (!detach) fallback();
		};
	} else {
		fallback();
	}

	return {
		setActive(value) {
			active = value;
			engine?.setActive(value);
			if (detach) post({ type: 'active', active: value });
		},
		setColor(value) {
			color = value;
			engine?.setTheme('dark', value);
			if (detach) post({ type: 'color', primary: primaryOf(value) });
		},
		destroy() {
			detach?.();
			worker?.terminate();
			engine?.unmount();
		}
	};
}
