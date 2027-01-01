import AxeBuilder from '@axe-core/playwright';
import { blockAnalytics, expect, test } from '../fixtures';

/**
 * E2E сценарії рейтингової системи ОТШ проти емуляторів (`demo-ratings`).
 * Перед запуском потрібно засіяти емулятор: `node scripts/ratings/seed-emulator.mjs`.
 *
 * Запуск: `npm run test:e2e:ratings`
 */
test.describe('Рейтинги ОТШ — викладач і адмін', () => {
	test('login roster renders, passes axe, and rejects wrong PIN with countdown', async ({ page }, testInfo) => {
		await page.goto('/ratings/');
		await expect(page.getByTestId('ratings-login-title')).toBeVisible();

		const axe = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa'])
			.analyze();
		const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
		expect(serious).toEqual([]);

		// Окремий викладач на кожен браузерний проєкт, щоб backoff не впливав на повторний прогін.
		const targetTid = testInfo.project.name === 'mobile-375' ? 'test-master-e' : 'test-dance';
		await page.getByTestId(`ratings-teacher-btn-${targetTid}`).click();
		await page.getByTestId('ratings-pin-input').fill('WRNG23');
		await page.getByTestId('ratings-submit-pin-btn').click();
		await expect(page.getByTestId('ratings-lockout-warning')).toBeVisible();
	});

	test('teacher logs in, edits linked fields, sees autosave, and checks mobile width', async ({ page }) => {
		await page.goto('/ratings/');
		await page.getByTestId('ratings-teacher-btn-test-master-t').click();
		await page.getByTestId('ratings-pin-input').fill('TEST23');
		await page.getByTestId('ratings-submit-pin-btn').click();

		await expect(page.getByTestId('ratings-my-groups-title')).toBeVisible();
		await page.getByTestId('ratings-group-card-6Т-18').click();
		await expect(page.getByTestId('ratings-group-title')).toHaveText('6Т-18');

		// Перевірка відсутності горизонтального переповнення на вузькому екрані
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth > document.documentElement.clientWidth
		);
		expect(overflow).toBe(false);

		await page.getByTestId('ratings-student-row-6xx18_s1').click();
		await expect(page.getByTestId('ratings-student-card-section')).toBeVisible();

		// Редагування відсотка роботи → автозбереження
		const workInput = page.getByTestId('ratings-work-percent-input');
		await workInput.fill('92');
		await workInput.blur();
		await expect(page.getByTestId('ratings-sync-status')).toContainText('Усе збережено', { timeout: 15_000 });
	});

	test('offline edit triggers logout guard and persists queued record', async ({ page, context }) => {
		await page.goto('/ratings/');
		await page.getByTestId('ratings-teacher-btn-test-master-t').click();
		await page.getByTestId('ratings-pin-input').fill('TEST23');
		await page.getByTestId('ratings-submit-pin-btn').click();
		await expect(page.getByTestId('ratings-my-groups-title')).toBeVisible();

		await page.getByTestId('ratings-group-card-6Т-18').click();
		await page.getByTestId('ratings-student-row-6xx18_s2').click();
		await context.setOffline(true);
		await page.getByTestId('ratings-work-percent-input').fill('88');
		await page.getByTestId('ratings-logout-btn').click();
		await expect(page.getByTestId('ratings-logout-guard-modal')).toBeVisible();
		await page.getByTestId('ratings-logout-stay-btn').click();
		await context.setOffline(false);
		await expect(page.getByTestId('ratings-sync-status')).toContainText('Усе збережено', { timeout: 20_000 });
	});

	test('admin logs in, issues PIN once, freezes semester', async ({ page }) => {
		await page.goto('/ratings/admin/');
		await page.getByTestId('ratings-admin-email-input').fill('admin@demo.test');
		await page.getByTestId('ratings-admin-password-input').fill('EmulatorAdminPassword123!');
		await page.getByTestId('ratings-admin-login-btn').click();
		await expect(page.getByTestId('ratings-admin-overview-section')).toBeVisible();

		await page.getByTestId('ratings-admin-tab-teachers-btn').click();
		await page.getByTestId('ratings-admin-issue-test-vocal-btn').click();
		await expect(page.getByTestId('ratings-admin-pin-reveal-panel')).toBeVisible();
		await page.getByTestId('ratings-admin-pins-dismiss-btn').click();
		await expect(page.getByTestId('ratings-admin-pin-reveal-panel')).toBeHidden();

		await page.getByTestId('ratings-admin-tab-settings-btn').click();
		await page.getByTestId('ratings-freeze-s1-btn').click();
		await expect(page.getByTestId('ratings-freeze-s1-btn')).toContainText('Закритий');
		await page.getByTestId('ratings-freeze-s1-btn').click();
		await expect(page.getByTestId('ratings-freeze-s1-btn')).toContainText('Відкритий');
	});

	test('teacher toggles NA and opens slot view', async ({ page }, testInfo) => {
		await page.goto('/ratings/');
		await page.getByTestId('ratings-teacher-btn-test-master-t').click();
		await page.getByTestId('ratings-pin-input').fill('TEST23');
		await page.getByTestId('ratings-submit-pin-btn').click();
		await expect(page.getByTestId('ratings-my-groups-title')).toBeVisible();

		await page.getByTestId('ratings-group-card-6Т-18').click();
		const studentRowId = testInfo.project.name === 'mobile-375' ? '6xx18_s4' : '6xx18_s3';
		await page.getByTestId(`ratings-student-row-${studentRowId}`).click();
		const naBtn = page.getByTestId('ratings-na-acting-toggle');
		await naBtn.click();
		await expect(page.getByTestId('ratings-subject-acting-value')).toHaveText('NA');
		await expect(page.getByTestId('ratings-sync-status')).toContainText('Усе збережено', { timeout: 15_000 });
		await naBtn.click();
		await expect(page.getByTestId('ratings-subject-acting-value')).toHaveText('—');
		await expect(page.getByTestId('ratings-sync-status')).toContainText('Усе збережено', { timeout: 15_000 });
		await expect(page.getByTestId('ratings-slots-section')).toBeVisible();
	});

	test('admin reset-all revokes active teacher session across two contexts', async ({ browser }) => {
		const teacherCtx = await browser.newContext();
		const adminCtx = await browser.newContext();
		await blockAnalytics(teacherCtx);
		await blockAnalytics(adminCtx);
		try {
			const teacherPage = await teacherCtx.newPage();
			await teacherPage.goto('/ratings/');
			await teacherPage.getByTestId('ratings-teacher-btn-test-speech').click();
			await teacherPage.getByTestId('ratings-pin-input').fill('TEST67');
			await teacherPage.getByTestId('ratings-submit-pin-btn').click();
			await expect(teacherPage.getByTestId('ratings-my-groups-title')).toBeVisible();

			const adminPage = await adminCtx.newPage();
			await adminPage.goto('/ratings/admin/');
			await adminPage.getByTestId('ratings-admin-email-input').fill('admin@demo.test');
			await adminPage.getByTestId('ratings-admin-password-input').fill('EmulatorAdminPassword123!');
			await adminPage.getByTestId('ratings-admin-login-btn').click();
			await expect(adminPage.getByTestId('ratings-admin-overview-section')).toBeVisible();

			await adminPage.getByTestId('ratings-admin-tab-teachers-btn').click();
			await adminPage.getByTestId('ratings-admin-revoke-test-speech-btn').click();
			await expect(adminPage.getByTestId('ratings-admin-teachers-message')).toContainText('Сесії відкликано');

			// Після sv++ + revokeRefreshTokens викладача одразу викидає на екран входу.
			await teacherPage.reload();
			await expect(teacherPage.getByTestId('ratings-login-title')).toBeVisible({ timeout: 15_000 });
		} finally {
			await teacherCtx.close();
			await adminCtx.close();
		}
	});

	test('admin reset-all requires exact confirmation word ПІДТВЕРДЖУЮ', async ({ page }) => {
		await page.goto('/ratings/admin/');
		await page.getByTestId('ratings-admin-email-input').fill('admin@demo.test');
		await page.getByTestId('ratings-admin-password-input').fill('EmulatorAdminPassword123!');
		await page.getByTestId('ratings-admin-login-btn').click();
		await expect(page.getByTestId('ratings-admin-overview-section')).toBeVisible();

		await page.getByTestId('ratings-admin-tab-teachers-btn').click();
		await page.getByTestId('ratings-admin-reset-all-btn').click();
		await expect(page.getByTestId('ratings-admin-reset-all-panel')).toBeVisible();

		const confirmBtn = page.getByTestId('ratings-admin-reset-confirm-btn');
		const input = page.getByTestId('ratings-admin-reset-confirm-input');
		await expect(confirmBtn).toBeDisabled();
		await input.fill('підтверджую');
		await expect(confirmBtn).toBeDisabled();
		await input.fill('ПІДТВЕРДЖУЮ');
		await expect(confirmBtn).toBeEnabled();
		// Закриваємо без натискання, щоб не скидати PIN для інших тестів у прогоні.
		await page.getByTestId('ratings-admin-reset-all-btn').click();
		await expect(page.getByTestId('ratings-admin-reset-all-panel')).toBeHidden();
	});
});
