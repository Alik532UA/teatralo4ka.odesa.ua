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
		await page.getByTestId('ratings-pin-input').fill('111111');
		await page.getByTestId('ratings-submit-pin-btn').click();
		await expect(page.getByTestId('ratings-lockout-warning')).toBeVisible();
	});

	test('teacher logs in, edits linked fields, sees autosave, and checks mobile width', async ({ page }) => {
		await page.goto('/ratings/');
		await page.getByTestId('ratings-teacher-btn-test-master-t').click();
		await page.getByTestId('ratings-pin-input').fill('482923');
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
		await page.getByTestId('ratings-pin-input').fill('482923');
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

	test('admin logs in, sees and reissues a PIN, freezes semester', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await page.goto('/ratings/admin/');
		await page.getByTestId('ratings-admin-email-input').fill('admin@demo.test');
		await page.getByTestId('ratings-admin-password-input').fill('EmulatorAdminPassword123!');
		await page.getByTestId('ratings-admin-login-btn').click();
		await expect(page.getByTestId('ratings-admin-overview-section')).toBeVisible();

		await page.getByTestId('ratings-admin-tab-teachers-btn').click();
		const pinCell = page.getByTestId('ratings-admin-copy-pin-test-vocal-btn');
		// Обидва проєкти Playwright ділять одну базу, тому значення з посіву вже могли замінити.
		await expect(pinCell).toHaveText(/^\d{6}$/);
		const before = await pinCell.innerText();
		// Натискання на PIN копіює його й каже про це.
		await pinCell.click();
		await expect(page.getByText('PIN скопійовано в буфер обміну')).toBeVisible();
		expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(before);
		await page.getByTestId('ratings-admin-issue-test-vocal-btn').click();
		await page.getByTestId('confirm-modal-confirm-btn').click();
		await expect(pinCell).not.toHaveText(before);
		await expect(pinCell).toHaveText(/^\d{6}$/);

		// Вкладка живе в адресі: оновлення сторінки не повертає на «Огляд».
		await page.reload();
		await expect(page.getByTestId('ratings-admin-teachers-section')).toBeVisible({ timeout: 15_000 });
		await expect(page).toHaveURL(/tab=teachers/);

		await page.getByTestId('ratings-admin-tab-settings-btn').click();
		await page.getByTestId('ratings-freeze-s1-btn').click();
		await page.getByTestId('confirm-modal-confirm-btn').click();
		await expect(page.getByTestId('ratings-freeze-s1-btn')).toContainText('Закритий');
		await page.getByTestId('ratings-freeze-s1-btn').click();
		await page.getByTestId('confirm-modal-confirm-btn').click();
		await expect(page.getByTestId('ratings-freeze-s1-btn')).toContainText('Відкритий');
	});

	test('teacher toggles NA and opens slot view', async ({ page }, testInfo) => {
		await page.goto('/ratings/');
		await page.getByTestId('ratings-teacher-btn-test-master-t').click();
		await page.getByTestId('ratings-pin-input').fill('482923');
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

	test('slow network shows optimistic update and completes sync', async ({ page }, testInfo) => {
		const studentId = testInfo.project.name === 'mobile-375' ? '6xx18_s4' : '6xx18_s3';
		const targetPct = testInfo.project.name === 'mobile-375' ? '79' : '77';
		let delayedCalls = 0;

		await page.route('**/applyChanges', async (route) => {
			delayedCalls += 1;
			await new Promise((resolve) => setTimeout(resolve, 1500));
			await route.continue();
		});

		await page.goto('/ratings/');
		await page.getByTestId('ratings-teacher-btn-test-master-t').click();
		await page.getByTestId('ratings-pin-input').fill('482923');
		await page.getByTestId('ratings-submit-pin-btn').click();
		await expect(page.getByTestId('ratings-my-groups-title')).toBeVisible();

		await page.getByTestId('ratings-group-card-6Т-18').click();
		await page.getByTestId(`ratings-student-row-${studentId}`).click();
		const workInput = page.getByTestId('ratings-work-percent-input');
		await workInput.fill(targetPct);
		await workInput.blur();

		await expect(page.getByTestId('ratings-field-work-value')).toContainText(`${targetPct} %`);
		await expect(page.getByTestId('ratings-sync-status')).not.toContainText('Усе збережено');
		await expect(page.getByTestId('ratings-sync-status')).toContainText('Усе збережено', { timeout: 20_000 });
		expect(delayedCalls).toBeGreaterThan(0);

		await page.unroute('**/applyChanges');
		await page.reload();
		await expect(page.getByTestId('ratings-student-card-section')).toBeVisible({ timeout: 20_000 });
		await expect(page.getByTestId('ratings-work-percent-input')).toHaveValue(targetPct, { timeout: 20_000 });
	});

	test('closing tab mid-sync persists inflight record and flushes on reopen', async ({ browser }, testInfo) => {
		const studentId = testInfo.project.name === 'mobile-375' ? '6xx18_s2' : '6xx18_s1';
		const targetPct = testInfo.project.name === 'mobile-375' ? '84' : '83';
		const ctx = await browser.newContext();
		await blockAnalytics(ctx);
		try {
			const page1 = await ctx.newPage();
			let releaseHold: (() => void) | null = null;
			const holdPromise = new Promise<void>((resolve) => {
				releaseHold = resolve;
			});
			let interceptedResolve: (() => void) | null = null;
			const interceptedPromise = new Promise<void>((resolve) => {
				interceptedResolve = resolve;
			});

			await page1.route('**/applyChanges', async (route) => {
				interceptedResolve?.();
				await holdPromise;
				await route.abort('connectionaborted').catch(() => {});
			});

			await page1.goto('/ratings/');
			await page1.getByTestId('ratings-teacher-btn-test-master-t').click();
			await page1.getByTestId('ratings-pin-input').fill('482923');
			await page1.getByTestId('ratings-submit-pin-btn').click();
			await expect(page1.getByTestId('ratings-my-groups-title')).toBeVisible();

			await page1.getByTestId('ratings-group-card-6Т-18').click();
			await page1.getByTestId(`ratings-student-row-${studentId}`).click();
			const workInput = page1.getByTestId('ratings-work-percent-input');
			await workInput.fill(targetPct);
			await workInput.blur();

			await interceptedPromise;
			await expect(page1.getByTestId('ratings-sync-status')).not.toContainText('Усе збережено');
			await page1.close();
			releaseHold?.();

			const page2 = await ctx.newPage();
			await page2.goto('/ratings/');
			await expect(page2.getByTestId('ratings-my-groups-title')).toBeVisible();
			await expect(page2.getByTestId('ratings-sync-status')).toContainText('Усе збережено', { timeout: 20_000 });
			await page2.getByTestId('ratings-group-card-6Т-18').click();
			await page2.getByTestId(`ratings-student-row-${studentId}`).click();
			await expect(page2.getByTestId('ratings-work-percent-input')).toHaveValue(targetPct);
		} finally {
			await ctx.close();
		}
	});

	test('two tabs sync live updates without conflicts or duplicate banners', async ({ page, context }, testInfo) => {
		const studentId = testInfo.project.name === 'mobile-375' ? '6xx18_s2' : '6xx18_s1';
		const targetPct = testInfo.project.name === 'mobile-375' ? '93' : '91';
		await page.goto('/ratings/');
		await page.getByTestId('ratings-teacher-btn-test-master-t').click();
		await page.getByTestId('ratings-pin-input').fill('482923');
		await page.getByTestId('ratings-submit-pin-btn').click();
		await expect(page.getByTestId('ratings-my-groups-title')).toBeVisible();
		await page.getByTestId('ratings-group-card-6Т-18').click();
		await page.getByTestId(`ratings-student-row-${studentId}`).click();
		await expect(page.getByTestId('ratings-work-percent-input')).toBeVisible();

		const page2 = await context.newPage();
		await page2.goto('/ratings/');
		await expect(page2.getByTestId('ratings-my-groups-title')).toBeVisible();
		await page2.getByTestId('ratings-group-card-6Т-18').click();
		await page2.getByTestId(`ratings-student-row-${studentId}`).click();

		const input1 = page.getByTestId('ratings-work-percent-input');
		await expect(input1).toBeVisible({ timeout: 10_000 });
		await input1.fill(targetPct);
		await input1.blur();
		await expect(page.getByTestId('ratings-sync-status')).toContainText('Усе збережено', { timeout: 20_000 });

		await expect(page2.getByTestId('ratings-work-percent-input')).toHaveValue(targetPct, { timeout: 15_000 });
		await expect(page2.getByTestId('ratings-rejected-banner')).toBeHidden();
		await expect(page2.getByTestId('ratings-foreign-banner')).toBeHidden();
		await page2.close();
	});

	test('full slot conflict flow via teacher and admin UI', async ({ browser }, testInfo) => {
		const studentId = testInfo.project.name === 'mobile-375' ? '6xx18_s6' : '6xx18_s5';
		const conflictId = `2026-2027_${studentId}_indSpeech`;
		const noteText = `Рішення E2E (${testInfo.project.name})`;

		const t1Ctx = await browser.newContext();
		const t2Ctx = await browser.newContext();
		const adminCtx = await browser.newContext();
		await blockAnalytics(t1Ctx);
		await blockAnalytics(t2Ctx);
		await blockAnalytics(adminCtx);
		try {
			// Викладач 1 першим займає слот indSpeech
			const t1Page = await t1Ctx.newPage();
			await t1Page.goto('/ratings/');
			await t1Page.getByTestId('ratings-teacher-btn-test-speech').click();
			await t1Page.getByTestId('ratings-pin-input').fill('482967');
			await t1Page.getByTestId('ratings-submit-pin-btn').click();
			await expect(t1Page.getByTestId('ratings-my-groups-title')).toBeVisible();
			await t1Page.getByTestId('ratings-group-card-6Т-18').click();
			await t1Page.getByTestId(`ratings-student-row-${studentId}`).click();
			await t1Page.getByTestId('ratings-claim-slot-indSpeech-btn').click();
			await expect(t1Page.getByTestId('ratings-slots-section')).toContainText('ваш', { timeout: 15_000 });

			// Викладач 2 подає запит на той самий слот → створюється суперечність
			const t2Page = await t2Ctx.newPage();
			await t2Page.goto('/ratings/');
			await t2Page.getByTestId('ratings-teacher-btn-test-master-t').click();
			await t2Page.getByTestId('ratings-pin-input').fill('482923');
			await t2Page.getByTestId('ratings-submit-pin-btn').click();
			await expect(t2Page.getByTestId('ratings-my-groups-title')).toBeVisible();
			await t2Page.getByTestId('ratings-group-card-6Т-18').click();
			await t2Page.getByTestId(`ratings-student-row-${studentId}`).click();
			await expect(t2Page.getByTestId('ratings-claim-slot-indSpeech-btn')).toContainText('Внести своє / запит');
			await t2Page.getByTestId('ratings-claim-slot-indSpeech-btn').click();
			await expect(t2Page.getByTestId('ratings-slots-section')).toContainText('ваш', { timeout: 15_000 });

			// Адмін бачить суперечність у UI та вирішує її
			const adminPage = await adminCtx.newPage();
			await adminPage.goto('/ratings/admin/');
			await adminPage.getByTestId('ratings-admin-email-input').fill('admin@demo.test');
			await adminPage.getByTestId('ratings-admin-password-input').fill('EmulatorAdminPassword123!');
			await adminPage.getByTestId('ratings-admin-login-btn').click();
			await expect(adminPage.getByTestId('ratings-admin-overview-section')).toBeVisible();

			await adminPage.getByTestId('ratings-admin-tab-conflicts-btn').click();
			const card = adminPage.getByTestId(`ratings-conflict-card-${conflictId}`);
			await expect(card).toBeVisible({ timeout: 15_000 });
			await expect(card).toContainText('відкрита');

			await adminPage.getByTestId(`ratings-cf-note-${conflictId}-input`).fill(noteText);
			await adminPage.getByTestId(`ratings-cf-keep-${conflictId}-btn`).click();
			await expect(card).toBeHidden({ timeout: 15_000 });

			await adminPage.getByTestId('ratings-conflicts-resolved-btn').click();
			const resolvedCard = adminPage.getByTestId(`ratings-conflict-card-${conflictId}`);
			await expect(resolvedCard).toBeVisible({ timeout: 15_000 });
			await expect(resolvedCard).toContainText('лишено поточного');
			await expect(resolvedCard).toContainText(noteText);
		} finally {
			await t1Ctx.close();
			await t2Ctx.close();
			await adminCtx.close();
		}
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
			await teacherPage.getByTestId('ratings-pin-input').fill('482967');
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
			await adminPage.getByTestId('confirm-modal-confirm-btn').click();
			await expect(adminPage.getByText('Сесії відкликано')).toBeVisible();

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

	test('admin opens the next school year and teachers follow the current one', async ({ page, browser }, testInfo) => {
		// Рік створюється раз на базу, а обидва проєкти ділять одну.
		test.skip(testInfo.project.name !== 'chromium');
		await page.goto('/ratings/admin/?tab=settings');
		await page.getByTestId('ratings-admin-email-input').fill('admin@demo.test');
		await page.getByTestId('ratings-admin-password-input').fill('EmulatorAdminPassword123!');
		await page.getByTestId('ratings-admin-login-btn').click();

		await page.getByTestId('ratings-admin-new-year-btn').click();
		await expect(page.getByTestId('ratings-admin-new-year-input')).toHaveValue('2027-2028');
		await expect(page.getByTestId('ratings-admin-roll-2Е-1-input')).toHaveValue('3Е-1');
		await page.getByTestId('ratings-admin-new-year-check-btn').click();
		await expect(page.getByTestId('ratings-admin-new-year-message')).toContainText('груп 2');
		await page.getByTestId('ratings-admin-new-year-create-btn').click();
		await expect(page).toHaveURL(/year=2027-2028/);
		await expect(page.getByTestId('ratings-admin-year-select')).toHaveValue('2027-2028');

		await page.getByTestId('ratings-admin-make-current-btn').click();
		await page.getByTestId('confirm-modal-confirm-btn').click();
		await expect(page.getByText('Поточний рік: 2027-2028')).toBeVisible();

		const teacherContext = await browser.newContext();
		await blockAnalytics(teacherContext);
		const teacher = await teacherContext.newPage();
		await teacher.goto('/ratings/');
		await teacher.getByTestId('ratings-teacher-btn-test-master-t').click();
		await teacher.getByTestId('ratings-pin-input').fill('482923');
		await teacher.getByTestId('ratings-submit-pin-btn').click();
		await expect(teacher.getByTestId('ratings-group-card-7Т-18')).toBeVisible();
		await expect(teacher.getByTestId('ratings-group-card-6Т-18')).toHaveCount(0);
		await teacherContext.close();

		// Попередній рік лишається доступним, і його можна знову зробити поточним.
		await page.getByTestId('ratings-admin-year-select').selectOption('2026-2027');
		await expect(page).toHaveURL(/year=2026-2027/);
		await page.getByTestId('ratings-admin-make-current-btn').click();
		await page.getByTestId('confirm-modal-confirm-btn').click();
		await expect(page.getByText('Поточний рік: 2026-2027')).toBeVisible();
	});
});
