import { expect, test } from './fixtures';
import { gotoReady } from './ready';

/**
 * Замість браузерної підказки з'являється наша (`utils/tooltips.ts`).
 *
 * Юніт-тест перевіряє логіку на заглушці Popover API; тут — що обробник
 * справді увімкнений на сайті, видимий і стоїть у межах вікна.
 */
test('title показується власним тултіпом і повертається', async ({ page, isMobile }) => {
	test.skip(isMobile, 'на дотику підказок немає');
	await gotoReady(page, '/');
	const link = page.locator('a[title]:visible, button[title]:visible').first();
	const title = await link.getAttribute('title');
	const marked = await link.elementHandle();

	await link.hover();
	const tip = page.locator('#app-tooltip');
	await expect(tip).toBeVisible();
	await expect(tip).toHaveText(title!);
	expect(await marked!.getAttribute('title'), 'стандартна підказка заглушена').toBe('');

	const box = (await tip.boundingBox())!;
	const view = page.viewportSize()!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(view.width);
	expect(box.y + box.height).toBeLessThanOrEqual(view.height);

	await page.mouse.move(0, 0);
	await expect(tip).toBeHidden();
	expect(await marked!.getAttribute('title')).toBe(title);
});
