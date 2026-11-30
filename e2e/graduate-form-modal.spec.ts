import { expect, test } from './fixtures';
import { gotoReady } from './ready';

/**
 * ВІКНО З АНКЕТОЮ GOOGLE — те, що в ньому належить НАМ.
 *
 * ## Звідки перевірка
 *
 * 2026-09-08 автор написав: «анкета google форми не скролиться у планшетному
 * режимі та не натискаються елементи в формі, хоча в звичайному desktop і в
 * телефонному режимі все працює». Відтворити це не вдалося: на п'яти ширинах,
 * у Chromium і в WebKit, з дотиком і без, у профілях iPad та Android-планшета
 * рамка лишалася зверху, прокручувалася й приймала натискання. Найімовірніше
 * винна емуляція пристрою в DevTools: синтетичний дотик і чужа (міжсайтова)
 * рамка там давно не дружать, і на живому планшеті цього немає.
 *
 * Але сама скарга показала, що це вікно НІЧИМ не було вкрите, хоч і має рівно
 * ті властивості, які роблять таку поразку можливою. Тому тут стережеться не
 * форма Google — її розмітка чужа й міняється без нас, — а три наші рішення,
 * кожне з яких поодинці дає той самий симптом «не скролиться й не натискається».
 *
 * ## Чому не чекаємо завантаження форми
 *
 * Перевірка не має залежати від того, чи відповів Google: усе, що тут
 * стережеться, — наше, і воно однакове з формою і без неї. Це навмисно: тест,
 * який червоніє від чужої мережі, перестають читати.
 */
const ПЛАНЕТА = '/projects/creativity-planet/';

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
});
