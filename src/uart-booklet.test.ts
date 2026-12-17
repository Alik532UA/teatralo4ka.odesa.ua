import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { POSTERS_LIST, POSTER_GROUPS, POSTER_THEMES } from '#lib/data/posters';
import { UART_SECRETS_BOOKLET, UART_BOOKLET_THEMES } from '#lib/data/uartSecretsBooklet';
import { UART_DOSVID_BOOKLET } from '#lib/data/uartDosvidBooklet';
import { UART_VIVCEKKI_A1, UART_VIVCEKKI_A1_CLEAN_SHOWTIMES, UART_VIVCEKKI_NIGHT_A1, UART_VIVCEKKI_TICKETS } from '#lib/data/uartVivcekkiA1';

describe('UArt «Дуже багато SEкретів» буклет A4', () => {
	it('зареєстрований у загальному реєстрі афіш школи POSTERS_LIST', () => {
		const meta = POSTERS_LIST.find((p) => p.id === 'uart-secrets-booklet');
		expect(meta).toBeDefined();
		expect(meta?.titleUk).toContain('Дуже багато SEкретів');
		expect(meta?.dateBadgeUk).toContain('7 листопада');
	});

	it('входить до групи 2026–2027 років у POSTER_GROUPS', () => {
		const group = POSTER_GROUPS.find((g) => g.id === '2026-2027');
		expect(group?.ids).toContain('uart-secrets-booklet');
	});

	it('має фірмові теми оформлення (темну та білу ощадну)', () => {
		const dark = POSTER_THEMES.find((t) => t.id === 'uart-dark');
		const light = POSTER_THEMES.find((t) => t.id === 'uart-light');
		expect(dark).toBeDefined();
		expect(light).toBeDefined();
		expect(dark?.forPosters).toContain('uart-secrets-booklet');
		expect(light?.forPosters).toContain('uart-secrets-booklet');
		expect(UART_BOOKLET_THEMES.length).toBeGreaterThanOrEqual(2);
	});

	it('містить 4 офіційні організації-презентери у шапці', () => {
		const presenters = UART_SECRETS_BOOKLET.presentersUk;
		expect(presenters).toHaveLength(4);
		expect(presenters[0]).toContain('Департамент культури');
		expect(presenters[1]).toContain('PRO.ТЕАТР');
		expect(presenters[2]).toContain('Одеська театральна школа');
		expect(presenters[3]).toContain('UArt');
	});

	it('містить повний склад дійових осіб та виконавців (9 записів)', () => {
		const cast = UART_SECRETS_BOOKLET.cast;
		expect(cast).toHaveLength(9);

		const expectedNames = [
			'Катерина Тютюнник',
			'Анастасія Загородна',
			'Кіра Любинська',
			'Поліна Койчева',
			'Софія Подьякова',
			'Маргарита Ковтун',
			'Крістіна Садоєва',
			'Тетяна Чупровська',
			'Павло Примак'
		];

		for (const name of expectedNames) {
			const found = cast.some((c) => c.actorUk === name);
			expect(found, `Актор/ка ${name} має бути у складі`).toBe(true);
		}

		// Перевірка мульти-ролі Павла Примака
		const prymak = cast.find((c) => c.actorUk === 'Павло Примак');
		expect(prymak?.characterUk).toContain('Вчителька');
		expect(prymak?.characterUk).toContain('Макс');
		expect(prymak?.characterUk).toContain('лікар');
	});

	it('містить повну постановочну команду, педагогів та адміністрацію', () => {
		const data = UART_SECRETS_BOOKLET;
		expect(data.directorUk).toContain('ФЕДІР ТКАЧ');
		expect(data.artisticDirectorUk).toContain('Федір Ткач');
		expect(data.durationUk).toContain('80');
		expect(data.premiereUk).toContain('7 листопада 2026');
		expect(data.ageBadge).toBe('14+');

		// Хореограф Стогул
		expect(data.crew.some((c) => c.namesUk.includes('Тетяна Стогул'))).toBe(true);
		// AI та IT підтримка
		expect(data.crew.some((c) => c.namesUk.includes('Алік Запольнов'))).toBe(true);
		// Директор Ткач
		expect(data.administration.some((a) => a.namesUk.includes('Олена Ткач'))).toBe(true);
	});

	it('усі файли зображень та логотипів існують у static/', () => {
		const files = [
			UART_SECRETS_BOOKLET.coverLeftImage,
			UART_SECRETS_BOOKLET.coverRightImage,
			UART_SECRETS_BOOKLET.a1ArtImage,
			UART_SECRETS_BOOKLET.a1TitleImage,
			UART_SECRETS_BOOKLET.a1LineupImage,
			UART_SECRETS_BOOKLET.a1BottomImage,
			UART_SECRETS_BOOKLET.concertUaQr,
			...UART_SECRETS_BOOKLET.logos.map((l) => l.src)
		];

		for (const file of files) {
			const diskPath = join(process.cwd(), 'static', file.replace(/^\//, ''));
			expect(existsSync(diskPath), `Файл ${file} має існувати на диску`).toBe(true);
		}
	});

	describe('Афіша A1 (вертикальна, одностороння з 3 варіантами)', () => {
		it('зареєстрована у POSTERS_LIST з назвою A1 та відзнакою премʼєри', () => {
			const meta = POSTERS_LIST.find((p) => p.id === 'uart-secrets-a1');
			expect(meta).toBeDefined();
			expect(meta?.titleUk).toContain('Дуже багато SEкретів');
			expect(meta?.titleUk).toContain('Афіша A1');
			expect(meta?.subtitleUk).toContain('A1');
			expect(meta?.dateBadgeUk).toContain('7 листопада');
		});

		it('входить до групи 2026–2027 років у POSTER_GROUPS', () => {
			const group = POSTER_GROUPS.find((g) => g.id === '2026-2027');
			expect(group?.ids).toContain('uart-secrets-a1');
		});

		it('має фірмові теми оформлення (темну театральну та білу ощадну)', () => {
			const dark = POSTER_THEMES.find((t) => t.id === 'uart-dark');
			const light = POSTER_THEMES.find((t) => t.id === 'uart-light');
			expect(dark?.forPosters).toContain('uart-secrets-a1');
			expect(light?.forPosters).toContain('uart-secrets-a1');
		});

		it('усі 3 компоненти варіантів та головний компонент існують на диску', () => {
			const components = [
				'src/lib/components/posters/UartSecretsA1Poster.svelte',
				'src/lib/components/posters/uart-a1/UartA1Variant1.svelte',
				'src/lib/components/posters/uart-a1/UartA1Variant2.svelte',
				'src/lib/components/posters/uart-a1/UartA1Variant3.svelte'
			];
			for (const file of components) {
				const diskPath = join(process.cwd(), file);
				expect(existsSync(diskPath), `Файл ${file} має існувати`).toBe(true);
			}
		});
	});

	describe('UArt «Досвід» буклет A4', () => {
		it('зареєстрований у загальному реєстрі афіш школи POSTERS_LIST', () => {
			const meta = POSTERS_LIST.find((p) => p.id === 'uart-dosvid-booklet');
			expect(meta).toBeDefined();
			expect(meta?.titleUk).toContain('Досвід');
			expect(meta?.dateBadgeUk).toContain('21 листопада');
		});

		it('входить до групи 2026–2027 років у POSTER_GROUPS', () => {
			const group = POSTER_GROUPS.find((g) => g.id === '2026-2027');
			expect(group?.ids).toContain('uart-dosvid-booklet');
		});

		it('має фірмові теми оформлення (темну та білу ощадну)', () => {
			const dark = POSTER_THEMES.find((t) => t.id === 'uart-dark');
			const light = POSTER_THEMES.find((t) => t.id === 'uart-light');
			expect(dark?.forPosters).toContain('uart-dosvid-booklet');
			expect(light?.forPosters).toContain('uart-dosvid-booklet');
		});

		it('містить 4 офіційні організації-презентери у шапці', () => {
			const presenters = UART_DOSVID_BOOKLET.presentersUk;
			expect(presenters).toHaveLength(4);
			expect(presenters[0]).toContain('Департамент культури');
			expect(presenters[1]).toContain('PRO.ТЕАТР');
			expect(presenters[2]).toContain('Одеська театральна школа');
			expect(presenters[3]).toContain('UArt');
		});

		it('містить повний склад дійових осіб та виконавців (10 записів)', () => {
			const cast = UART_DOSVID_BOOKLET.cast;
			expect(cast).toHaveLength(10);

			const expectedNames = [
				'Віра Васильєва',
				'Єлизавета Горецька',
				'Майя Чернова',
				'Єва Шестака',
				'Марія Єнькова',
				'Євгенія Іващенко',
				'Марія Орлова',
				'Дар’я Овсянникова',
				'Алісія Лазаренко',
				'Федір Ткач',
				'Дем’ян Лівітчук',
				'Артем Дейсадзе'
			];

			for (const name of expectedNames) {
				const found = cast.some((c) => c.actorUk.includes(name));
				expect(found, `Актор/ка ${name} має бути у складі`).toBe(true);
			}
		});

		it('містить постановочну команду, авторів, педагогів та синопсис', () => {
			const data = UART_DOSVID_BOOKLET;
			expect(data.directorUk).toContain('ТЕТЯНА ІСАЧКІНА');
			expect(data.artisticDirectorUk).toContain('Федір Ткач');
			expect(data.durationUk).toContain('70');
			expect(data.premiereUk).toContain('21 листопада 2026');
			expect(data.ageBadge).toBe('14+');
			expect(data.synopsisUk).toContain('сповідь підлітків');

			// Хореограф Стогул
			expect(data.crew.some((c) => c.namesUk.includes('Тетяна Стогул'))).toBe(true);
			// Художнє оформлення Майорова
			expect(data.crew.some((c) => c.namesUk.includes('Ольга Майорова') && c.roleUk.includes('Художнє оформлення'))).toBe(true);
			// Світло Онойченко
			expect(data.crew.some((c) => c.namesUk.includes('Єлизавета Онойченко'))).toBe(true);
			// IT-підтримка, типографіка Запольнов
			expect(data.crew.some((c) => c.namesUk.includes('Алік Запольнов') && c.roleUk.includes('IT-підтримка, типографіка'))).toBe(true);
			// Вокал Бакіна, Подзігун
			expect(data.teachers.some((t) => t.namesUk.includes('Наталія Бакіна') && t.namesUk.includes('Ганна Подзігун'))).toBe(true);
		});

		it('усі файли зображень та логотипів існують у static/', () => {
			const files = [
				UART_DOSVID_BOOKLET.coverLeftImage,
				UART_DOSVID_BOOKLET.coverRightImage,
				UART_DOSVID_BOOKLET.concertUaQr,
				...UART_DOSVID_BOOKLET.logos.map((l) => l.src)
			];

			for (const file of files) {
				const diskPath = join(process.cwd(), 'static', file.replace(/^\//, ''));
				expect(existsSync(diskPath), `Файл ${file} має існувати на диску`).toBe(true);
			}
		});

		it('усі svelte-компоненти буклету існують на диску', () => {
			const components = [
				'src/lib/components/posters/UartDosvidBookletPoster.svelte',
				'src/lib/components/posters/UartDosvidCoverSheet.svelte',
				'src/lib/components/posters/UartDosvidInsideSheet.svelte'
			];
			for (const file of components) {
				const diskPath = join(process.cwd(), file);
				expect(existsSync(diskPath), `Файл ${file} має існувати`).toBe(true);
			}
		});
	});

	describe('Афіша A1 «Вівцеккі та Козулетті»', () => {
		it('зареєстрована у POSTERS_LIST у форматі a1-portrait', () => {
			const meta = POSTERS_LIST.find((p) => p.id === 'uart-vivcekki-a1');
			expect(meta).toBeDefined();
			expect(meta?.titleUk).toContain('Вівцеккі та Козулетті');
			expect(meta?.format).toBe('a1-portrait');
			expect(meta?.dateBadgeUk).toContain('23–24 грудня');
		});

		it('входить до групи 2026–2027 років у POSTER_GROUPS', () => {
			const group = POSTER_GROUPS.find((g) => g.id === '2026-2027');
			expect(group?.ids).toContain('uart-vivcekki-a1');
		});

		it('має доступні теми оформлення у POSTER_THEMES', () => {
			const cream = POSTER_THEMES.find((t) => t.id === 'warm-cream');
			const light = POSTER_THEMES.find((t) => t.id === 'uart-light');
			expect(cream?.forPosters).toContain('uart-vivcekki-a1');
			expect(light?.forPosters).toContain('uart-vivcekki-a1');
		});

		it('містить усі 4 покази (23 та 24 грудня о 11:00 та 13:00)', () => {
			expect(UART_VIVCEKKI_A1.showtimes).toHaveLength(2);
			expect(UART_VIVCEKKI_A1.showtimes[0].times).toEqual(['11:00', '13:00']);
			expect(UART_VIVCEKKI_A1.showtimes[1].times).toEqual(['11:00', '13:00']);
			expect(UART_VIVCEKKI_A1.ticketsUrl).toBe('https://concert.ua/uk/events/vivtsekki-ta-kozuletti-odesa');
		});

		it('версія 2 (чиста) містить 11:00, 13:00 і 15:00 на 23 та 24 грудня', () => {
			expect(UART_VIVCEKKI_A1_CLEAN_SHOWTIMES).toHaveLength(2);
			expect(UART_VIVCEKKI_A1_CLEAN_SHOWTIMES[0].times).toEqual(['11:00', '13:00', '15:00']);
			expect(UART_VIVCEKKI_A1_CLEAN_SHOWTIMES[1].times).toEqual(['11:00', '13:00', '15:00']);
		});

		it('усі файли зображень та компонент існують на диску', () => {
			const staticFiles = [
				UART_VIVCEKKI_A1.bgImage,
				UART_VIVCEKKI_A1.qrImage,
				'/brand/big-emblem/svg/big-emblem-2025-color-color-hands-text.svg',
				'/brand/theatre-projects/pro-teatr-logo-transparent-light.webp',
				'/brand/theatre-projects/uart-logo-transparent-light.webp'
			];
			for (const file of staticFiles) {
				const diskPath = join(process.cwd(), 'static', file.replace(/^\//, ''));
				expect(existsSync(diskPath), `Файл ${file} має існувати у static/`).toBe(true);
			}
			expect(
				existsSync(join(process.cwd(), 'src/lib/components/posters/UartVivcekkiA1Poster.svelte'))
			).toBe(true);
		});
	});

	describe('Квитки A4 «Вівцеккі та Козулетті» (4 горизонтальні квитки на A4)', () => {
		it('зареєстровані у POSTERS_LIST у форматі a4-portrait на 24 грудня о 15:00', () => {
			const meta = POSTERS_LIST.find((p) => p.id === 'uart-vivcekki-tickets');
			expect(meta).toBeDefined();
			expect(meta?.titleUk).toContain('Вівцеккі та Козулетті');
			expect(meta?.titleUk).toContain('Квитки');
			expect(meta?.format).toBe('a4-portrait');
			expect(meta?.dateBadgeUk).toContain('24 грудня');
			expect(meta?.dateBadgeUk).toContain('15:00');
		});

		it('входять до групи 2026–2027 років у POSTER_GROUPS', () => {
			const group = POSTER_GROUPS.find((g) => g.id === '2026-2027');
			expect(group?.ids).toContain('uart-vivcekki-tickets');
		});

		it('мають теми оформлення та параметри 4 квитків на 24 грудня о 15:00', () => {
			const cream = POSTER_THEMES.find((t) => t.id === 'warm-cream');
			const dark = POSTER_THEMES.find((t) => t.id === 'uart-dark');
			const light = POSTER_THEMES.find((t) => t.id === 'uart-light');
			expect(cream?.forPosters).toContain('uart-vivcekki-tickets');
			expect(dark?.forPosters).toContain('uart-vivcekki-tickets');
			expect(light?.forPosters).toContain('uart-vivcekki-tickets');

			expect(UART_VIVCEKKI_TICKETS.ticketCount).toBe(4);
			expect(UART_VIVCEKKI_TICKETS.dateUk).toBe('24 грудня 2026');
			expect(UART_VIVCEKKI_TICKETS.time).toBe('15:00');
		});

		it('фонове зображення та компоненти існують на диску', () => {
			const diskBg = join(process.cwd(), 'static', UART_VIVCEKKI_TICKETS.bgImage.replace(/^\//, ''));
			expect(existsSync(diskBg), `Файл ${UART_VIVCEKKI_TICKETS.bgImage} має існувати у static/`).toBe(true);
			expect(
				existsSync(join(process.cwd(), 'src/lib/components/posters/UartVivcekkiTicketsPoster.svelte'))
			).toBe(true);
			expect(
				existsSync(join(process.cwd(), 'src/lib/components/posters/UartVivcekkiTicketCard.svelte'))
			).toBe(true);
		});
	});

	describe('Вечірня афіша A1 «Вівцеккі та Козулетті» (15:00, 17:00)', () => {
		it('зареєстрована у POSTERS_LIST у форматі a1-portrait з показами 15:00 та 17:00', () => {
			const meta = POSTERS_LIST.find((p) => p.id === 'uart-vivcekki-night-a1');
			expect(meta).toBeDefined();
			expect(meta?.titleUk).toContain('Вівцеккі та Козулетті');
			expect(meta?.format).toBe('a1-portrait');
			expect(meta?.dateBadgeUk).toContain('23–24 грудня');
			expect(meta?.dateBadgeUk).toContain('15:00, 17:00');
		});

		it('входить до групи 2026–2027 років у POSTER_GROUPS та підтримує теми uart-dark і uart-light', () => {
			const group = POSTER_GROUPS.find((g) => g.id === '2026-2027');
			expect(group?.ids).toContain('uart-vivcekki-night-a1');
			const dark = POSTER_THEMES.find((t) => t.id === 'uart-dark');
			const light = POSTER_THEMES.find((t) => t.id === 'uart-light');
			expect(dark?.forPosters).toContain('uart-vivcekki-night-a1');
			expect(light?.forPosters).toContain('uart-vivcekki-night-a1');
		});

		it('містить покази лише о 15:00 та 17:00 на 23 і 24 грудня і правильний Concert.ua QR/URL', () => {
			expect(UART_VIVCEKKI_NIGHT_A1.showtimes).toHaveLength(2);
			expect(UART_VIVCEKKI_NIGHT_A1.showtimes[0].times).toEqual(['15:00', '17:00']);
			expect(UART_VIVCEKKI_NIGHT_A1.showtimes[1].times).toEqual(['15:00', '17:00']);
			expect(UART_VIVCEKKI_NIGHT_A1.ticketsUrl).toBe('https://concert.ua/uk/events/vivtsekki-ta-kozuletti-odesa');
			expect(UART_VIVCEKKI_NIGHT_A1.qrImage).toBe('/posters/vivcekki-kozuletti-qr.svg');
		});

		it('фонове зображення, бейдж Concert.ua та компонент існують на диску', () => {
			const staticFiles = [
				UART_VIVCEKKI_NIGHT_A1.bgImage,
				UART_VIVCEKKI_NIGHT_A1.qrImage,
				UART_VIVCEKKI_NIGHT_A1.concertBadgeImage
			];
			for (const file of staticFiles) {
				const diskPath = join(process.cwd(), 'static', file.replace(/^\//, ''));
				expect(existsSync(diskPath), `Файл ${file} має існувати у static/`).toBe(true);
			}
			expect(
				existsSync(join(process.cwd(), 'src/lib/components/posters/UartVivcekkiNightA1Poster.svelte'))
			).toBe(true);
		});
	});
});

