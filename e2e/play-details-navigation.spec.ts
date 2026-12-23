import { expect, test } from './fixtures';
import { gotoReady } from './ready';

/**
 * Подробиці вистави при переході БЕЗ перезавантаження.
 *
 * ## Що саме тут стережеться
 *
 * У бандлі лежать лише картки вистав; примітки, дати, учасники й нагороди
 * сторінка отримує від `+page.server.ts` (`data/playCardKeys.ts`). При прямому
 * заході вони вже в HTML, а при переході всередині сайту їдуть окремим
 * `__data.json` — і саме цей шлях решта перевірок не проходить: вони
 * відкривають сторінки адресою.
 */

/** Вистава з приміткою, датою показу й майстром — тобто з подробицями, яких немає в картці. */
const ID = 'den-narodzhennia-infanty-2026';
const МАЙСТЕР = 'fedir-tkach';

test('подробиці доїжджають з переліку на виставу й далі до майстра', async ({ page }) => {
	await gotoReady(page, '/projects/galaxy-graduates/plays');
	await page.evaluate(() => Object.assign(window, { безПерезавантаження: true }));

	/* Без відомого складу вистава типово прихована, а пошук це знімає. */
	await page.getByTestId('galaxy-plays-search-input').fill('Інфанти');
	await page.getByTestId(`galaxy-plays-row-link-${ID}`).click();
	await expect(page.getByTestId('play-note-text')).toContainText('Ткач');

	await page.getByTestId(`play-master-${МАЙСТЕР}`).click();
	await expect(page).toHaveURL(new RegExp(`/residents/adults/${МАЙСТЕР}/?$`));
	await expect(page.locator(`a[href*="/plays/${ID}"]`).first()).toBeAttached();

	expect(
		await page.evaluate(() => 'безПерезавантаження' in window),
		'перехід перезавантажив сторінку — шлях через `__data.json` не перевірено'
	).toBe(true);
});
