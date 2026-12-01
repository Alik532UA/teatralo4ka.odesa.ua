import { expect, test } from './fixtures';
import { gotoReady } from './ready';

/**
 * ВІКНО ВЛАСНОЇ АНКЕТИ ВИПУСКНИКА / УЧНЯ — розміри, фокус, режим учня та поля.
 *
 * ## Звідки базові перевірки
 *
 * 2026-09-08 автор помітив симптом «анкета не скролиться й не натискається» на
 * планшетній ширині. Тут стережуться три рішення, кожне з яких поодинці дає
 * той самий ефект (висота вікна через `dvh`, відсутність перекриття згори,
 * прохід клавішею `Tab`), а також сценарій учня без кроку вибору року вступу та
 * однакова висота полів на вкладці «Про себе».
 */
const ПЛАНЕТА = '/projects/creativity-planet/';
const ФОРМА_УЧНЯ = '/projects/creativity-planet/form/';

/** Ширини, на яких автор бачив різницю. Планшетна — та сама, що в скарзі. */
const ШИРИНИ = [
	{ назва: 'десктоп', width: 1280, height: 900 },
	{ назва: 'планшет', width: 820, height: 1180 },
	{ назва: 'планшет-лежачи', width: 1180, height: 820 }
];

test.describe('вікно з анкетою', () => {
	for (const { назва, width, height } of ШИРИНИ) {
		test(`${назва}: вікно має справжню висоту, і рамка згори`, async ({ page }) => {
			await page.setViewportSize({ width, height });
			await gotoReady(page, ПЛАНЕТА);
			await page.getByTestId('creativity-planet-form-btn').click();

			const вікно = page.getByTestId('graduate-form-modal');
			await expect(вікно).toBeVisible();

			/*
			 * ВИСОТА. `height: min(90dvh, 880px)` — єдине місце в проєкті, де
			 * `dvh` стоїть у `height`, а не в `max-height`: якщо браузер не знає
			 * цієї одиниці, він викидає властивість цілком, і вікно складається
			 * до висоти шапки. Знадвору це виглядає рівно як скарга автора.
			 *
			 * Чесно про межу цієї перевірки: САМ ФОЛБЕК на `vh` вона не стереже —
			 * Chromium знає `dvh`, тож зняття фолбека тут нічого не зробить
			 * червоним. Стережеться наслідок: висота вікна, хай би що її забрало.
			 */
			const висота = (await вікно.boundingBox())?.height ?? 0;
			expect(висота, `вікно склалося до ${Math.round(висота)} px`).toBeGreaterThan(
				Math.min(height * 0.6, 500)
			);

			const зверху = await page.evaluate(() => {
				const панель = document.querySelector('[data-testid="graduate-questionnaire-panel"]');
				if (!панель) return 'форми немає';
				const r = панель.getBoundingClientRect();
				const е = document.elementFromPoint(r.left + r.width / 2, r.top + 40);
				return е && панель.contains(е) ? 'OK' : е?.tagName ?? 'нічого';
			});
			expect(зверху, 'над анкетою лежить щось зайве — крізь нього не натиснути').toBe('OK');
		});
	}

	test('Tab доводить до самої анкети, а не крутиться по шапці вікна', async ({ page }) => {
		await gotoReady(page, ПЛАНЕТА);
		await page.getByTestId('creativity-planet-form-btn').click();
		await expect(page.getByTestId('graduate-form-modal')).toBeVisible();

		let дійшли = false;
		for (let i = 0; i < 10 && !дійшли; i += 1) {
			await page.keyboard.press('Tab');
			дійшли = await page.evaluate(() => {
				const панель = document.querySelector('[data-testid="graduate-questionnaire-panel"]');
				return Boolean(панель && document.activeElement && панель.contains(document.activeElement));
			});
		}
		expect(дійшли, 'Tab не заходить в анкету — заповнити її з клавіатури неможливо').toBe(true);
	});

	test('анкета учня одразу відкриває Контакти (5 кроків, без року вступу) й має три рівні поля на вкладці «Про себе»', async ({ page }) => {
		await gotoReady(page, ФОРМА_УЧНЯ);

		await expect(page.getByTestId('gq-step-1-section')).toHaveCount(0);
		await expect(page.getByTestId('gq-step-2-section')).toBeVisible();
		await expect(page.getByTestId('gq-student-lookup-btn')).toBeVisible();
		await expect(page.getByTestId('gq-prev-step-btn')).toBeDisabled();

		await page.getByTestId('gq-mode-full-tab').click();
		await expect(page.getByTestId('gq-step-1-section')).toHaveCount(0);

		const bioBox = await page.getByTestId('gq-bio-input').boundingBox();
		const extraBox = await page.getByTestId('gq-extra-input').boundingBox();
		const noteBox = await page.getByTestId('gq-applicant-note-input').boundingBox();
		expect(bioBox?.height).toBeGreaterThan(80);
		expect(Math.abs((bioBox?.height ?? 0) - (extraBox?.height ?? 0))).toBeLessThanOrEqual(2);
		expect(Math.abs((bioBox?.height ?? 0) - (noteBox?.height ?? 0))).toBeLessThanOrEqual(2);
	});

	for (const { width, height } of [
		{ width: 375, height: 667 },
		{ width: 412, height: 915 },
		{ width: 320, height: 568 }
	]) {
		test(`мобільна анкета (${width}×${height}): роки, кнопка пропуску й галерея не обрізаються`, async ({ page }) => {
			await page.setViewportSize({ width, height });
			await gotoReady(page, '/projects/galaxy-graduates/form/');

			await page.getByTestId('gq-year-pill-2021-btn').click();
			await expect(page.getByTestId('gq-hero-year-panel')).toBeVisible();
			await page.waitForTimeout(150);

			const heroCheck = await page.evaluate(() => {
				const panel = document.querySelector('[data-testid="graduate-questionnaire-panel"]')!;
				const panelRect = panel.getBoundingClientRect();
				const neighbors = [...document.querySelectorAll('.gq__hero-neighbor')];
				const clipped = neighbors.filter((el) => {
					const r = el.getBoundingClientRect();
					const side = el.closest('.gq__hero-side')?.getBoundingClientRect();
					return !side || r.left < side.left - 1 || r.right > side.right + 1;
				});
				const skipBtn = document.querySelector('[data-testid="gq-skip-year-btn"]')!;
				const skipRect = skipBtn.getBoundingClientRect();
				return {
					neighborCount: neighbors.length,
					clippedCount: clipped.length,
					skipRightOverflow: skipRect.right - panelRect.right
				};
			});

			expect(heroCheck.clippedCount, 'сусідні роки обрізалися по краях').toBe(0);
			if (width >= 375) {
				expect(heroCheck.neighborCount, 'на 375px+ хоча б 2 сусідніх роки мають вміщатися').toBeGreaterThanOrEqual(2);
			}
			expect(heroCheck.skipRightOverflow, 'кнопка пропуску вилізла за правий край').toBeLessThanOrEqual(1);

			await page.getByTestId('gq-step-nav-2-btn').click();
			await page.getByTestId('gq-name-input').fill('Тестовий Випускник');
			await page.getByTestId('gq-step-nav-3-btn').click();
			const gallery = page.locator('#gq-gallery-input');
			await expect(gallery).toBeVisible();
			const galleryBox = await gallery.boundingBox();
			const panelBox = await page.getByTestId('graduate-questionnaire-panel').boundingBox();
			expect(galleryBox?.height, 'textarea галереї стиснувся по висоті').toBeGreaterThanOrEqual(45);
			expect((galleryBox?.x ?? 0) + (galleryBox?.width ?? 0)).toBeLessThanOrEqual(
				(panelBox?.x ?? 0) + (panelBox?.width ?? 0) + 1
			);

			await page.locator('.gq__switch-label').click();
			await expect(page.getByTestId('gq-photo-inline-messengers-panel')).toBeVisible();
			await page.getByTestId('gq-step-nav-4-btn').click();
			await expect
				.poll(
					async () =>
						page.evaluate(() => {
							const stepper = document.querySelector('.gq__stepper');
							const step4 = document.querySelector('[data-testid="gq-step-nav-4-btn"]');
							const step5 = document.querySelector('[data-testid="gq-step-nav-5-btn"]');
							if (!stepper || !step4 || !step5) return { nextVisible: false, centerDelta: 999 };
							const sr = stepper.getBoundingClientRect();
							const r4 = step4.getBoundingClientRect();
							const r5 = step5.getBoundingClientRect();
							return {
								nextVisible: r5.left >= sr.left - 1 && r5.right <= sr.right + 1,
								centerDelta: Math.abs(sr.left + sr.width / 2 - (r4.left + r4.width / 2))
							};
						}),
					{ message: 'активний крок 4 має бути відцентрований і показувати крок 5' }
				)
				.toEqual(expect.objectContaining({ nextVisible: true }));
			const finalCenterDelta = await page.evaluate(() => {
				const stepper = document.querySelector('.gq__stepper')!;
				const step4 = document.querySelector('[data-testid="gq-step-nav-4-btn"]')!;
				const sr = stepper.getBoundingClientRect();
				const r4 = step4.getBoundingClientRect();
				return Math.abs(sr.left + sr.width / 2 - (r4.left + r4.width / 2));
			});
			expect(finalCenterDelta, 'активний крок 4 має бути відцентрований').toBeLessThanOrEqual(20);

			const innerScrollCheck = await page.evaluate(() => {
				const boxes = [...document.querySelectorAll('.gq__chips--compact, .gq__items--scroll')];
				const withInnerScroll = boxes.filter((el) => {
					const ov = getComputedStyle(el).overflowY;
					return (ov === 'auto' || ov === 'scroll') && el.scrollHeight > el.clientHeight + 2;
				});
				const visibleChips = [...document.querySelectorAll('.gq__chips--compact .gq__chip')].filter(
					(el) => getComputedStyle(el).display !== 'none'
				);
				return {
					withInnerScrollCount: withInnerScroll.length,
					visibleChipsCount: visibleChips.length
				};
			});
			expect(innerScrollCheck.withInnerScrollCount, 'на смартфоні не має бути внутрішніх скролів').toBe(0);
			expect(innerScrollCheck.visibleChipsCount, 'мають відображатися адаптивні підказки').toBeGreaterThan(0);
		});
	}

	test('мобільна модалка (375×667): степпер кроків тягнеться до країв екрана', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 667 });
		await gotoReady(page, ПЛАНЕТА);
		await page.getByTestId('creativity-planet-form-btn').click();
		await expect(page.getByTestId('graduate-form-modal')).toBeVisible();

		const edgeCheck = await page.evaluate(() => {
			const modal = document.querySelector('[data-testid="graduate-form-modal"]')!.getBoundingClientRect();
			const stepper = document.querySelector('.gq__stepper')!.getBoundingClientRect();
			return {
				leftGap: Math.abs(stepper.left - modal.left),
				rightGap: Math.abs(modal.right - stepper.right)
			};
		});
		expect(edgeCheck.leftGap, 'лівий край степпера не доходить до краю модалки').toBeLessThanOrEqual(1);
		expect(edgeCheck.rightGap, 'правий край степпера не доходить до краю модалки').toBeLessThanOrEqual(1);
	});
});
