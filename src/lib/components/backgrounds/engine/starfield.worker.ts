/**
 * Фоновий потік зіркового поля: малює `StarfieldScene` на `OffscreenCanvas`.
 *
 * Навіщо це не на головному потоці — у докблоці `starfieldHost`.
 */
import { StarfieldScene } from './starfieldScene';
import type { StarfieldMessage, StarfieldReply } from './starfieldHost';

const scope = self as unknown as {
	postMessage(message: StarfieldReply): void;
	onmessage: ((e: MessageEvent<StarfieldMessage>) => void) | null;
};

const scene = new StarfieldScene((size) => new OffscreenCanvas(size, size));

let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let primary = '';
let reducedMotion = false;
let active = true;
let hidden = false;
let frame = 0;

function draw() {
	if (ctx) scene.draw(ctx, primary, performance.now());
}

/** Цикл крутиться лише тоді, коли поле видно й рух дозволено. */
function sync() {
	const running = !!ctx && active && !hidden && !reducedMotion;
	if (running && !frame) {
		const loop = () => {
			draw();
			frame = requestAnimationFrame(loop);
		};
		loop();
	} else if (!running && frame) {
		cancelAnimationFrame(frame);
		frame = 0;
	}
}

function resize(width: number, height: number, dpr: number) {
	if (!canvas || !ctx) return;
	canvas.width = Math.round(width * dpr);
	canvas.height = Math.round(height * dpr);
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	scene.init(width, height);
	// За «зменшити рух» — один нерухомий кадр, як і на головному потоці.
	if (reducedMotion) draw();
}

scope.onmessage = ({ data }) => {
	switch (data.type) {
		case 'init':
			canvas = data.canvas;
			ctx = canvas.getContext('2d');
			primary = data.primary;
			reducedMotion = data.reducedMotion;
			active = data.active;
			hidden = data.hidden;
			resize(data.width, data.height, data.dpr);
			break;
		case 'resize':
			resize(data.width, data.height, data.dpr);
			break;
		case 'pointer':
			scene.pointer(data.x, data.y);
			break;
		case 'leave':
			scene.pointerLeave();
			break;
		case 'color':
			primary = data.primary;
			break;
		case 'active':
			active = data.active;
			break;
		case 'hidden':
			hidden = data.hidden;
			break;
	}
	sync();
};

const supported =
	typeof requestAnimationFrame === 'function' &&
	typeof OffscreenCanvas === 'function' &&
	!!new OffscreenCanvas(1, 1).getContext('2d');

scope.postMessage(supported ? 'ready' : 'unsupported');
