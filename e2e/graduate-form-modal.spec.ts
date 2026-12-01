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
});
