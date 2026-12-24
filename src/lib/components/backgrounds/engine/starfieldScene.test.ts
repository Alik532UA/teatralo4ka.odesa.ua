import { describe, expect, it, vi } from 'vitest';
import { StarfieldScene, type StarfieldContext } from './starfieldScene';

/** Канвас, який лише пам'ятає виклики: перевіряється лічба, а не пікселі. */
function fakeContext() {
	const gradient = { addColorStop: vi.fn() };
	return {
		clearRect: vi.fn(),
		beginPath: vi.fn(),
		arc: vi.fn(),
		fill: vi.fn(),
		stroke: vi.fn(),
		drawImage: vi.fn(),
		createRadialGradient: vi.fn(() => gradient),
		globalAlpha: 1,
		fillStyle: '',
		strokeStyle: ''
	};
}

function scene(width = 1920, height = 1080) {
	const sprite = fakeContext();
	const field = new StarfieldScene(
		() => ({ getContext: () => sprite }) as unknown as HTMLCanvasElement
	);
	field.init(width, height);
	return field;
}

const paint = (field: StarfieldScene, now: number) => {
	const ctx = fakeContext();
	field.draw(ctx as unknown as StarfieldContext, 'rgba(207, 228, 255, ', now);
	return ctx;
};

describe('StarfieldScene', () => {
	it('кількість зірок іде за площею й має стелю', () => {
		expect(scene(900, 1000).stars.length).toBe(100);
		expect(scene(3840, 2160).stars.length).toBe(220);
	});

	it('кожна зірка дає світіння та ядро', () => {
		const field = scene();
		const ctx = paint(field, 1000);
		expect(ctx.drawImage).toHaveBeenCalledTimes(field.stars.length);
		expect(ctx.arc).toHaveBeenCalledTimes(field.stars.length);
	});

	it('курсор малює ауру й розштовхує зірку поруч, а вихід його гасить', () => {
		const field = scene();
		const star = field.stars[0];
		Object.assign(star, { x: 500, y: 500 });
		field.pointer(470, 500);
		let ctx = fakeContext();
		for (let i = 0; i < 40; i++) ctx = paint(field, 1000 + i * 16);
		expect(ctx.createRadialGradient).toHaveBeenCalled();
		expect(field.mouseActive).toBe(true);
		// Ниток від зірок до курсора немає.
		expect(ctx.stroke).not.toHaveBeenCalled();

		field.pointerLeave();
		for (let i = 0; i < 200; i++) ctx = paint(field, 2000 + i * 16);
		expect(ctx.createRadialGradient).not.toHaveBeenCalled();
	});

	it('курсор далеко за полем не рахується', () => {
		const field = scene();
		field.pointer(-500, -500);
		paint(field, 1000);
		expect(field.mouseActive).toBe(false);
	});
});
