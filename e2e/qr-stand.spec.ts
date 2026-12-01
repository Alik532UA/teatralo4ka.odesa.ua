import { expect, test } from './fixtures';
import { gotoReady, waitForAnimations } from './ready';

test.describe('QR-система та режим стенда', () => {
	test('на планшеті/стенді клік по Telegram у Hero перехоплюється в QR-модалку і закривається Escape', async ({
		page
	}, testInfo) => {
		test.skip(
			testInfo.project.name === 'mobile',
			'на сенсорному пристрої з pointer: coarse режим adaptive відкриває месенджер напряму, не QR'
		);
		await page.setViewportSize({ width: 1024, height: 800 });
		await gotoReady(page, '/');
		await waitForAnimations(page);

		const tgBtn = page.getByTestId('hero-social-tg-btn');
		await tgBtn.scrollIntoViewIfNeeded();
		await tgBtn.click();
		const overlay = page.getByTestId('qr-modal-overlay');
		await expect(overlay).toBeVisible();
		await expect(page.getByTestId('qr-code-container').locator('img')).toBeVisible();

		await page.keyboard.press('Escape');
		await expect(overlay).toBeHidden();
	});

	test('кнопка QR у контакт-меню викладача відкриває модалку навіть при ?stand=messengers', async ({
		page
	}) => {
		await gotoReady(page, '/residents/adults?stand=messengers');
		await page.locator('a[href*="/residents/adults/"]').first().click();
		await waitForAnimations(page);

		const editBtn = page.getByTestId('master-profile-edit-btn');
		await editBtn.evaluate((el) => {
			const rect = el.getBoundingClientRect();
			window.scrollBy(0, rect.top - window.innerHeight * 0.65);
		});
		await editBtn.click();

		const menu = page.getByTestId('master-profile-card-contact-menu');
		await expect(menu).toBeVisible();
		const qrBtn = page.getByTestId('master-profile-card-contact-qr-btn');
		await expect(qrBtn).toBeVisible();
		await qrBtn.click();

		const overlay = page.getByTestId('qr-modal-overlay');
		await expect(overlay).toBeVisible();
		await page.getByTestId('qr-modal-close-btn').click();
		await expect(overlay).toBeHidden();
	});
});
