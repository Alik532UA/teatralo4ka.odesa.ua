import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { gotoReady } from './ready';

/**
 * У СПОКОЇ ГАЛАКТИКА НЕ ПРОСИТЬ КАДРІВ У ГОЛОВНОГО ПОТОКУ.
 *
 * Будь-який постійний цикл `requestAnimationFrame` тут змушує браузер щокадру
 * перераховувати стилі всіх п'ятисот зірок (замір і причина — у
 * `backgrounds/engine/starfieldHost.ts`). Оком це не видно на потужному
 * комп'ютері й одразу видно на слабкому, тому перевірка рахує виклики.
 */
async function countFrames(page: Page) {
	await page.addInitScript(() => {
		const original = window.requestAnimationFrame.bind(window);
		const counted = window as unknown as { __frames: number };
		counted.__frames = 0;
		window.requestAnimationFrame = (callback) => {
			counted.__frames++;
			return original(callback);
		};
	});
}

async function framesPerTwoSeconds(page: Page) {
	const read = () => page.evaluate(() => (window as unknown as { __frames: number }).__frames);
	const before = await read();
	await page.waitForTimeout(2000);
	return (await read()) - before;
}

test.describe('кадри головного потоку в спокої', () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	for (const [name, path] of [
		['галактика', '/projects/galaxy-graduates/'],
		['галактика з відкритою карткою', '/projects/galaxy-graduates/?g=albina-abuladze']
	]) {
		test(name, async ({ page }) => {
			await countFrames(page);
			await gotoReady(page, path);
			await expect(page.locator('.lane').first()).toBeAttached();
			// Завантаження й поява облич позаду.
			await page.waitForTimeout(4000);
			// Один постійний цикл — це близько 120 викликів за дві секунди.
			expect(await framesPerTwoSeconds(page)).toBeLessThan(10);
		});
	}

	test('зірки малює фоновий потік', async ({ page }) => {
		await gotoReady(page, '/projects/galaxy-graduates/');
		await expect.poll(() => page.workers().length).toBeGreaterThan(0);
		// Канвас віддається після відповіді потоку. Питати його раніше не можна:
		// перший же `getContext` лишив би канвас на головному потоці назавжди.
		await page.waitForTimeout(2000);
		const owner = await page.locator('.galaxy canvas.starfield').evaluate((node) => {
			try {
				return (node as HTMLCanvasElement).getContext('2d') ? 'main' : 'worker';
			} catch {
				return 'worker';
			}
		});
		expect(owner).toBe('worker');
	});
});
