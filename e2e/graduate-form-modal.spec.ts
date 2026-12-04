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

			const introPhrasesWrap = await page.evaluate(() => {
				const parts = [...document.querySelectorAll('[data-testid="gq-step-1-intro-text"] .gq__phrase')];
				return parts.every((el) => {
					const cs = getComputedStyle(el);
					const lh = parseFloat(cs.lineHeight) || 22;
					return el.getBoundingClientRect().height <= lh * 1.45;
				});
			});
			expect(introPhrasesWrap, 'обидві фрази заголовка мають триматися цілими').toBe(true);

			const nextBtn = page.getByTestId('gq-next-step-btn');
			await expect(nextBtn).toBeEnabled();
			await expect(nextBtn).toHaveClass(/gq__btn--outline/);
			await expect(nextBtn).not.toHaveClass(/gq__btn--primary/);

			await page.getByTestId('gq-year-pill-2021-btn').click();
			await expect(page.getByTestId('gq-hero-year-panel')).toBeVisible();
			await expect(nextBtn).toHaveClass(/gq__btn--primary/);
			await page.evaluate(async () => {
				await Promise.all(
					document
						.querySelectorAll('[data-testid="gq-hero-year-panel"] *')
						.values()
						.flatMap((el) => el.getAnimations().map((a) => a.finished.catch(() => {})))
				);
			});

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
				const dots = [...document.querySelectorAll('[data-testid="gq-people-list"] .gq__person-dot')];
				const hasPhotoFlags = dots.map((d) => Boolean(d.querySelector('.gq__person-avatar')));
				const firstInitialIdx = hasPhotoFlags.indexOf(false);
				const photoAfterInitial =
					firstInitialIdx !== -1 && hasPhotoFlags.slice(firstInitialIdx).some(Boolean);
				return {
					neighborCount: neighbors.length,
					clippedCount: clipped.length,
					skipRightOverflow: skipRect.right - panelRect.right,
					skipHeight: skipRect.height,
					skipScrollOverflow: skipBtn.scrollWidth - skipBtn.clientWidth,
					photoAfterInitial
				};
			});

			expect(heroCheck.clippedCount, 'сусідні роки обрізалися по краях').toBe(0);
			if (width >= 375) {
				expect(heroCheck.neighborCount, 'на 375px+ хоча б 2 сусідніх роки мають вміщатися').toBeGreaterThanOrEqual(2);
			}
			expect(heroCheck.skipRightOverflow, 'кнопка пропуску вилізла за правий край').toBeLessThanOrEqual(1);
			expect(heroCheck.skipHeight, 'кнопка пропуску має бути в один рядок').toBeLessThanOrEqual(42);
			expect(heroCheck.skipScrollOverflow, 'текст кнопки пропуску має вміщатися по ширині').toBeLessThanOrEqual(2);
			expect(heroCheck.photoAfterInitial, 'спочатку мають іти всі люди з фото, потім без фото').toBe(false);

			await page.getByTestId('gq-step-nav-2-btn').click();
			await expect(nextBtn).toHaveClass(/gq__btn--outline/);
			await page.getByTestId('gq-name-input').fill('Тестовий Випускник');
			await expect(nextBtn).toHaveClass(/gq__btn--primary/);
			await page.getByTestId('gq-step-nav-3-btn').click();
			await expect(nextBtn).toHaveClass(/gq__btn--outline/);
			const gallery = page.locator('#gq-gallery-input');
			await expect(gallery).toBeVisible();
			await page.evaluate(async () => {
				const stage = document.querySelector('.gq__step-stage');
				if (!stage) return;
				const finite = stage
					.getAnimations({ subtree: true })
					.filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
				await Promise.all(finite.map((a) => a.finished.catch(() => {})));
			});
			const galleryBox = await gallery.boundingBox();
			const panelBox = await page.getByTestId('graduate-questionnaire-panel').boundingBox();
			expect(galleryBox?.height, 'textarea галереї стиснувся по висоті').toBeGreaterThanOrEqual(45);
			expect((galleryBox?.x ?? 0) + (galleryBox?.width ?? 0)).toBeLessThanOrEqual(
				(panelBox?.x ?? 0) + (panelBox?.width ?? 0) + 1
			);

			const photoMarquee = page.locator('#gq-photo + .gq__marquee-ph');
			if (width <= 375) {
				await expect(photoMarquee).toBeVisible();
				await expect(page.locator('#gq-photo')).toHaveAttribute('data-gq-marquee', 'true');
			}
			const extraAvatar = page.locator('#gq-extra-avatar');
			await expect(extraAvatar).toHaveAttribute('data-gq-marquee', 'true');
			await expect(page.locator('#gq-extra-avatar + .gq__marquee-ph')).toBeVisible();
			const marqueeTargets = width <= 375 ? ['#gq-photo', '#gq-extra-avatar'] : ['#gq-extra-avatar'];
			for (const selector of marqueeTargets) {
				const marqueeEdgeCheck = await page.evaluate((sel) => {
					const inp = document.querySelector(sel)!;
					const ph = document.querySelector(`${sel} + .gq__marquee-ph`)!;
					const ir = inp.getBoundingClientRect();
					const pr = ph.getBoundingClientRect();
					const cs = getComputedStyle(ph);
					return {
						leftGap: pr.left - ir.left,
						rightGap: ir.right - pr.right,
						mask: cs.maskImage
					};
				}, selector);
				expect(marqueeEdgeCheck.mask, `${selector}: marquee не має мати градієнтної маски`).toBe('none');
				expect(marqueeEdgeCheck.leftGap, `${selector}: marquee має доходити до лівої межі інпута`).toBeLessThanOrEqual(2.5);
				expect(marqueeEdgeCheck.rightGap, `${selector}: marquee має доходити до правої межі інпута`).toBeLessThanOrEqual(2.5);
				expect(
					Math.abs(marqueeEdgeCheck.leftGap - marqueeEdgeCheck.rightGap),
					`${selector}: відступи marquee з боків мають бути однакові`
				).toBeLessThanOrEqual(1);
			}
			await extraAvatar.fill('https://example.com/extra.jpg');
			await expect(page.locator('#gq-extra-avatar + .gq__marquee-ph')).toBeHidden();
			await extraAvatar.fill('');

			await page.locator('.gq__switch-label').click();
			await expect(page.getByTestId('gq-photo-inline-messengers-panel')).toBeVisible();
			await expect(nextBtn).toHaveClass(/gq__btn--primary/);
			const focusClearance = await page.evaluate(() => {
				const card = document.querySelector('[data-testid="gq-step-3-section"]')!;
				const slider = document.querySelector('.gq__switch-label .switch-slider')!;
				const stepper = document.querySelector('.gq__stepper')!;
				const step3 = document.querySelector('[data-testid="gq-step-nav-3-btn"]')!;
				const sr = stepper.getBoundingClientRect();
				const r3 = step3.getBoundingClientRect();
				return {
					cardOverflowX: getComputedStyle(card).overflowX,
					sliderLeftClearance: slider.getBoundingClientRect().left - card.getBoundingClientRect().left,
					stepTopClearance: r3.top - sr.top,
					stepBottomClearance: sr.bottom - r3.bottom
				};
			});
			expect(focusClearance.cardOverflowX, 'картка не має обрізати фокус з боків').toBe('visible');
			expect(focusClearance.stepTopClearance, 'кільце фокусу кроку згори не має обрізатися').toBeGreaterThanOrEqual(3.5);
			expect(focusClearance.stepBottomClearance, 'кільце фокусу кроку знизу не має обрізатися').toBeGreaterThanOrEqual(3.5);
			await page.getByTestId('gq-step-nav-4-btn').click();
			await expect
				.poll(
					async () =>
						page.evaluate(() => {
							const stepper = document.querySelector('.gq__stepper');
							const step4 = document.querySelector('[data-testid="gq-step-nav-4-btn"]');
							const step5 = document.querySelector('[data-testid="gq-step-nav-5-btn"]');
							if (!stepper || !step4 || !step5) return { nextVisible: false, centered: false };
							const sr = stepper.getBoundingClientRect();
							const r4 = step4.getBoundingClientRect();
							const r5 = step5.getBoundingClientRect();
							return {
								nextVisible: r5.left >= sr.left - 1 && r5.right <= sr.right + 1,
								centered: Math.abs(sr.left + sr.width / 2 - (r4.left + r4.width / 2)) <= 20
							};
						}),
					{ message: 'активний крок 4 має бути відцентрований і показувати крок 5' }
				)
				.toEqual({ nextVisible: true, centered: true });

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

			const railCheck = await page.evaluate(() => {
				const rail = document.querySelector('.gq__chips--avatar-rail');
				const firstName = rail?.querySelector('.gq__chip-name');
				return {
					height: rail?.getBoundingClientRect().height ?? 999,
					canScrollX: (rail?.scrollWidth ?? 0) > (rail?.clientWidth ?? 0),
					nameHidden: firstName ? getComputedStyle(firstName).display === 'none' : false
				};
			});
			expect(railCheck.height, 'ряд аватарок має займати один рядок').toBeLessThanOrEqual(56);
			expect(railCheck.canScrollX, 'ряд аватарок має гортатися по горизонталі').toBe(true);
			expect(railCheck.nameHidden, 'на смартфоні підказки без імен').toBe(true);

			await page.locator('[data-testid^="gq-master-chip-"]').first().click();
			await expect(page.locator('[data-testid^="gq-master-chip-"]')).toHaveCount(0);

			await page.locator('[data-testid^="gq-teacher-chip-"]').first().click();
			await expect(page.locator('[data-testid^="gq-teacher-chip-"]').first()).toBeVisible();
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

		await page.getByTestId('gq-name-input').fill('Тестовий Учень');
		await page.getByTestId('gq-step-nav-3-btn').click();
		const modalFocusCheck = await page.evaluate(() => {
			const modalBody = document.querySelector('.form-modal__body')!;
			const slider = document.querySelector('.gq__switch-label .switch-slider')!;
			const gq = document.querySelector('.gq')!;
			return {
				gqOverflowX: getComputedStyle(gq).overflowX,
				sliderLeftClearance: slider.getBoundingClientRect().left - modalBody.getBoundingClientRect().left
			};
		});
		expect(modalFocusCheck.gqOverflowX, 'контейнер .gq не має обрізати контур фокуса').toBe('visible');
		expect(modalFocusCheck.sliderLeftClearance, 'перемикач має мати запас ліворуч для контуру фокуса').toBeGreaterThanOrEqual(8);
	});

	test('модалка випускника: заставка, фокус року, свайп і зняття затемнення після вибору року', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.clock.install();
		await gotoReady(page, '/projects/galaxy-graduates/');

		await page.clock.pauseAt(Date.now() + 5_000);
		await page.getByTestId('galaxy-open-form-btn').click();
		await page.clock.runFor(50);

		const modal = page.getByTestId('graduate-form-modal');
		await expect(modal).toBeVisible();

		const panel = page.getByTestId('graduate-questionnaire-panel');
		await expect(panel).toHaveAttribute('data-gq-stage', 'splash');
		const pillBox = await page.getByTestId('gq-year-pill-2015-btn').boundingBox();
		if (pillBox) {
			await page.mouse.move(pillBox.x + pillBox.width / 2, pillBox.y + pillBox.height / 2);
		}
		const hiddenOnSplashHover = await page.evaluate(() => {
			const pill2025 = document.querySelector('[data-testid="gq-year-pill-2025-btn"]');
			const pill2015 = document.querySelector('[data-testid="gq-year-pill-2015-btn"]');
			return {
				op2025: pill2025 ? parseFloat(getComputedStyle(pill2025).opacity) : -1,
				op2015: pill2015 ? parseFloat(getComputedStyle(pill2015).opacity) : -1
			};
		});
		expect(hiddenOnSplashHover.op2025, 'при наведенні під час заставки роки не мають проявлятися').toBe(0);
		expect(hiddenOnSplashHover.op2015, 'під курсором під час заставки рік не має світитися').toBe(0);

		await page.clock.fastForward(1100);
		await expect(panel).toHaveAttribute('data-gq-stage', 'intro', { timeout: 3000 });
		const titleCenteredDuringIntro = await page.evaluate(() => {
			const header = document.querySelector('[data-testid="graduate-form-header"]')!;
			const title = document.querySelector('[data-testid="graduate-form-title"]')!;
			const hr = header.getBoundingClientRect();
			const tr = title.getBoundingClientRect();
			return Math.abs(hr.left + hr.width / 2 - (tr.left + tr.width / 2));
		});
		expect(titleCenteredDuringIntro, 'під час етапу intro заголовок має лишатися по центру').toBeLessThanOrEqual(8);

		await page.clock.fastForward(2800);
		await page.clock.resume();
		await expect(panel).toHaveAttribute('data-gq-stage', 'ambient', { timeout: 7000 });

		await expect
			.poll(async () =>
				page.evaluate(() => {
					const stepper = document.querySelector('.gq__stepper');
					const bottom = document.querySelector('.gq__bottom');
					const modes = document.querySelector('.form-modal__modes');
					const vals = [stepper, bottom, modes].map((el) =>
						el ? parseFloat(getComputedStyle(el).opacity) : -1
					);
					return vals.every((v) => v >= 0.18 && v <= 0.32);
				})
			)
			.toBe(true);

		await page.locator('.gq__bottom').hover();
		await expect
			.poll(async () =>
				page.evaluate(() => {
					const bottom = document.querySelector('.gq__bottom');
					return bottom ? parseFloat(getComputedStyle(bottom).opacity) : 0;
				})
			)
			.toBeGreaterThanOrEqual(0.95);

		await page.getByTestId('gq-year-pill-2021-btn').hover();
		await expect
			.poll(async () =>
				page.evaluate(() => {
					const other = document.querySelector('[data-testid="gq-year-pill-2025-btn"]');
					return other ? parseFloat(getComputedStyle(other).opacity) : 1;
				})
			)
			.toBeLessThanOrEqual(0.55);

		await page.mouse.move(10, 10);
		await page.getByTestId('gq-year-pill-2021-btn').click();
		await expect(page.getByTestId('gq-hero-year-btn')).toContainText('2021');
		await expect(panel).not.toHaveAttribute('data-gq-stage', /splash|intro|years|header|ambient/);

		const noScrollOrJump = await page.evaluate(() => {
			const modalBody = document.querySelector('.form-modal__body');
			if (!modalBody) return true;
			return modalBody.scrollHeight <= modalBody.clientHeight + 2;
		});
		expect(noScrollOrJump, 'під час вильоту аватарів модалка не має давати вертикальний скрол').toBe(true);

		await page.evaluate(async () => {
			const strip = document.querySelector('[data-testid="gq-hero-year-panel"]');
			if (!strip) return;
			await Promise.all(strip.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {})));
		});

		const heroBox2021 = await page.getByTestId('gq-hero-year-btn').boundingBox();
		const searchBox2021 = await page.locator('#gq-person-search').boundingBox();

		const heroPanelBox = await page.getByTestId('gq-hero-year-panel').boundingBox();
		expect(heroPanelBox).not.toBeNull();
		const cx = (heroPanelBox?.x ?? 0) + (heroPanelBox?.width ?? 0) / 2;
		const cy = (heroPanelBox?.y ?? 0) + (heroPanelBox?.height ?? 0) / 2;
		await page.mouse.move(cx, cy);
		await page.mouse.down();
		await page.mouse.move(cx - 56, cy, { steps: 6 });
		await page.mouse.up();
		await expect(page.getByTestId('gq-hero-year-btn')).toContainText('2022');

		const heroBox2022 = await page.getByTestId('gq-hero-year-btn').boundingBox();
		const searchBox2022 = await page.locator('#gq-person-search').boundingBox();
		expect(Math.abs((heroBox2022?.y ?? 0) - (heroBox2021?.y ?? 0))).toBeLessThanOrEqual(1.5);
		expect(Math.abs((heroBox2022?.height ?? 0) - (heroBox2021?.height ?? 0))).toBeLessThanOrEqual(1.5);
		expect(Math.abs((searchBox2022?.y ?? 0) - (searchBox2021?.y ?? 0))).toBeLessThanOrEqual(1.5);

		const nextBtn = page.getByTestId('gq-next-step-btn');
		await expect(nextBtn).toHaveClass(/gq__btn--primary/);
		await nextBtn.click();
		await expect(page.getByTestId('gq-step-2-section')).toBeVisible();

		await expect(nextBtn).toHaveClass(/gq__btn--outline/);
		const nameBoxBefore = await page.getByTestId('gq-name-input').boundingBox();
		await nextBtn.click();
		await expect(page.getByTestId('toast-message-error')).toBeVisible();
		await expect(page.getByTestId('gq-error')).toHaveCount(0);
		const nameBoxAfter = await page.getByTestId('gq-name-input').boundingBox();
		expect(Math.abs((nameBoxAfter?.y ?? 0) - (nameBoxBefore?.y ?? 0))).toBeLessThanOrEqual(1);

		for (const vp of [
			{ width: 1280, height: 900 },
			{ width: 740, height: 900 }
		]) {
			await page.setViewportSize(vp);
			const gradInput = page.getByTestId('gq-grad-year-input');
			await gradInput.fill('2021');
			await expect(panel).not.toHaveAttribute('data-gq-animating', 'true');
			await page.waitForTimeout(150);
			const readScaleAndInput = () =>
				page.evaluate(() => {
					const gq = document.querySelector('.gq')!;
					const inp = document.querySelector('[data-testid="gq-grad-year-input"]')!;
					return {
						scale: parseFloat(getComputedStyle(gq).getPropertyValue('--gq-s') || '1'),
						height: inp.getBoundingClientRect().height
					};
				});
			const beforeClear = await readScaleAndInput();
			if (vp.width >= 1200) {
				expect(beforeClear.scale, 'після переходу з кроку 1 на 1280×900 масштаб має порахуватися одразу (>1)').toBeGreaterThan(1.02);
			}
			await gradInput.click();
			await gradInput.fill('');
			await page.waitForTimeout(150);
			const afterClear = await readScaleAndInput();
			await gradInput.fill('2021');
			await page.waitForTimeout(150);
			const afterRefill = await readScaleAndInput();
			expect(Math.abs(afterClear.scale - beforeClear.scale), `${vp.width}×${vp.height}: --gq-s не має стрибати при очищенні року`).toBeLessThanOrEqual(0.005);
			expect(Math.abs(afterRefill.scale - beforeClear.scale), `${vp.width}×${vp.height}: --gq-s не має стрибати при повторному введенні року`).toBeLessThanOrEqual(0.005);
			expect(Math.abs(afterClear.height - beforeClear.height)).toBeLessThanOrEqual(1);
			expect(Math.abs(afterRefill.height - beforeClear.height)).toBeLessThanOrEqual(1);
		}

		// Прямий сценарій: на «1. Випуск» обрати рік і випускника -> перейти в «2. Контакти» -> видалити рік випуску
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.getByTestId('gq-step-nav-1-btn').click();
		await expect(page.getByTestId('gq-step-1-section')).toBeVisible();
		await page.locator('[data-testid="gq-people-list"] .gq__person-dot').first().click();
		await expect(page.getByTestId('gq-step-2-section')).toBeVisible();
		const readContactsMetrics = () =>
			page.evaluate(() => {
				const gq = document.querySelector('.gq')!;
				const inp = document.querySelector('[data-testid="gq-grad-year-input"]')!;
				return {
					scale: parseFloat(getComputedStyle(gq).getPropertyValue('--gq-s') || '1'),
					height: inp.getBoundingClientRect().height
				};
			});
		const pickedBeforeClear = await readContactsMetrics();
		expect(pickedBeforeClear.scale, 'після вибору випускника крок 2 одразу має бути масштабований').toBeGreaterThan(1.02);
		const gradInputPicked = page.getByTestId('gq-grad-year-input');
		await gradInputPicked.click();
		await gradInputPicked.fill('');
		await page.waitForTimeout(450);
		const pickedAfterClear = await readContactsMetrics();
		expect(Math.abs(pickedAfterClear.scale - pickedBeforeClear.scale), 'видалення року після вибору випускника не має змінювати --gq-s').toBeLessThanOrEqual(0.005);
		expect(Math.abs(pickedAfterClear.height - pickedBeforeClear.height)).toBeLessThanOrEqual(1);
	});
});
