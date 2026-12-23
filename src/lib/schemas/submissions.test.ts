import { describe, expect, it } from 'vitest';
import { addMessages, init } from 'svelte-i18n';
import uk from '#lib/i18n/locales/uk.json';
import { GraduateSubmissionSchema, packSubmissionLists, unpackSubmissionLists } from './submissions';

addMessages('uk', uk);
init({ fallbackLocale: 'uk', initialLocale: 'uk' });
import { canManageSubmissions } from '#lib/services/userProfile';
import {
	extractNameFromRawText,
	formatSubmissionAsProfileJson,
	formatSubmissionAsText,
	formatSubmissionDate,
	stripEmpty
} from '#lib/services/submissions';
import {
	buildSubmissionPayload,
	filterPeopleForStep,
	getAvailableYears,
	suggestGroups,
	suggestMasters,
	suggestNickname,
	suggestPlays,
	suggestTeachers,
	validateStructuredForm
} from '#lib/utils/questionnaireHelpers';
import {
	buildExistingAvatarDecisions,
	extractIndexPrefill,
	extractProfilePrefill,
	isDraftForPerson,
	loadPersonProfilePrefill
} from '#lib/utils/questionnairePrefill';
import { QuestionnaireForm } from '#lib/controllers/questionnaire.svelte';
import { computeYearGridLayout, splitYearsIntoRows } from '#lib/utils/yearGridLayout';

describe('GraduateSubmissionSchema та помічники анкети', () => {
	it('валідує коректну анкету випускника', () => {
		const res = GraduateSubmissionSchema.safeParse({
			variant: 'graduate',
			name: 'Маргарита Резнік',
			departments: ['theatre'],
			graduationYear: 2026,
			enrollmentYear: 2021,
			nickname: 'margarita',
			plays: [{ year: 2026, title: '«Дім Бернарди Альби»', role: 'Мартіріо' }]
		});
		expect(res.success).toBe(true);
	});

	it('відхиляє анкету без імені або без відділення', () => {
		expect(
			GraduateSubmissionSchema.safeParse({
				variant: 'student',
				name: 'А',
				departments: []
			}).success
		).toBe(false);
	});

	it('форматує анкету в текст і JSON профілю', () => {
		const sub = GraduateSubmissionSchema.parse({
			variant: 'graduate',
			name: 'Юліана Тимонова',
			departments: ['theatre'],
			graduationYear: 2026,
			nickname: 'ylcchk',
			instagram: '@wizxx.xar',
			youtube: 'https://www.youtube.com/@test',
			extraSocials: [{ network: 'TikTok', url: '@test_tt' }],
			groups: ['Пріколісти'],
			masters: [{ id: 'svitlana-ryskina', name: 'Риськіна Світлана Миколаївна' }],
			plays: [{ year: 2026, title: '«Тінь»', playId: 'tin-2026', role: 'Юлія Джулія' }]
		});

		const txt = formatSubmissionAsText(sub);
		expect(txt).toContain('Юліана Тимонова');
		expect(txt).toContain('Пріколісти');
		expect(txt).toContain('2026 ─ «Тінь», Юлія Джулія');
		expect(txt).toContain('YouTube: https://www.youtube.com/@test');
		expect(txt).toContain('TikTok: @test_tt');

		const json = JSON.parse(formatSubmissionAsProfileJson(sub));
		expect(json.slug).toBe('ylcchk');
		expect(json.plays[0].fromRegistry).toBeUndefined();
		expect(json.unlinkedGroups).toBeUndefined();
		expect(json.socials[0].url).toBe('https://www.instagram.com/wizxx.xar');
		expect(json.socials.some((s: { network: string }) => s.network === 'youtube')).toBe(true);
		expect(json.socials.some((s: { network: string }) => s.network === 'tiktok')).toBe(true);
	});

	it('фільтрує підказки людей, груп, майстрів та вистав із бази', () => {
		expect(filterPeopleForStep('graduate', 2026, 'Резнік').some((p) => p.slug === 'margarita')).toBe(true);
		expect(suggestGroups('Прікол', 2026).some((g) => g.slug === 'prikolisty')).toBe(true);
		expect(suggestMasters('Риськіна').some((m) => m.id === 'svitlana-ryskina')).toBe(true);
		expect(suggestPlays('Тінь', 2026).some((p) => p.id === 'tin-2026')).toBe(true);
	});

	it('розраховує сітку років так, щоб усі роки вміщувались у доступну висоту', () => {
		for (const count of [31, 45]) {
			const layout = computeYearGridLayout(count, 740, 340);
			const rows = splitYearsIntoRows(Array.from({ length: count }, (_, i) => i), layout.cols);
			const estRowH = layout.fontPx * 1.2 + layout.padY * 2;
			expect(rows.length * estRowH).toBeLessThanOrEqual(360);
		}
		const tall = computeYearGridLayout(31, 980, 520);
		const tallRows = splitYearsIntoRows(Array.from({ length: 31 }, (_, i) => i), tall.cols);
		const tallRowH = tall.fontPx * 1.2 + tall.padY * 2;
		const tallTotalH = tallRows.length * tallRowH + Math.max(0, tallRows.length - 1) * tall.gapPx;
		expect(tallTotalH).toBeLessThanOrEqual(520);
		expect(tallTotalH).toBeGreaterThan(430);
		const staggered = splitYearsIntoRows(Array.from({ length: 31 }, (_, i) => i), 7).map((r) => r.length);
		expect(staggered).toEqual([7, 6, 7, 6, 5]);
	});

	it('підтримує текстову анкету для месенджера та витягує імʼя з шаблону', () => {
		const raw = '🌌 Галактика випускників\n👔 Ім\'я Прізвище: Олена Коваль\n🎉 Рік випуску: 2019';
		expect(extractNameFromRawText(raw)).toBe('Олена Коваль');
		const parsed = GraduateSubmissionSchema.safeParse({
			variant: 'graduate',
			mode: 'text',
			rawText: raw,
			name: extractNameFromRawText(raw),
			departments: ['theatre']
		});
		expect(parsed.success).toBe(true);
	});

	it('обмежує кількість додаткових аватарок до 8 і фото галереї до 64', () => {
		const valid = GraduateSubmissionSchema.safeParse({
			variant: 'graduate',
			name: 'Марія Іванова',
			departments: ['theatre'],
			avatarViaMessenger: true,
			extraAvatars: Array.from({ length: 8 }, (_, i) => `https://example.com/a${i}.jpg`),
			galleryPhotos: Array.from({ length: 64 }, (_, i) => `https://example.com/g${i}.jpg`)
		});
		expect(valid.success).toBe(true);
		if (valid.success) {
			expect(formatSubmissionAsText(valid.data)).toContain('надішлю особисто в месенджер');
		}

		const tooManyAvatars = GraduateSubmissionSchema.safeParse({
			variant: 'graduate',
			name: 'Марія Іванова',
			departments: ['theatre'],
			extraAvatars: Array.from({ length: 9 }, (_, i) => `https://example.com/a${i}.jpg`)
		});
		expect(tooManyAvatars.success).toBe(false);

		const tooManyGallery = GraduateSubmissionSchema.safeParse({
			variant: 'graduate',
			name: 'Марія Іванова',
			departments: ['theatre'],
			galleryPhotos: Array.from({ length: 65 }, (_, i) => `https://example.com/g${i}.jpg`)
		});
		expect(tooManyGallery.success).toBe(false);
	});

	it('підтягує викладачів та їхні предмети при виборі існуючого профілю', () => {
		const indexTeachers = extractIndexPrefill(
			{
				id: 'test-grad',
				slug: 'test-grad',
				name: 'Тест Випускник',
				graduationYear: 2020,
				departments: ['theatre'],
				teachers: [{ id: 'olena-prorok', subjects: ['Фортепіано'] }]
			},
			'graduate'
		).teachers;
		expect(indexTeachers[0]).toEqual({
			id: 'olena-prorok',
			name: 'Пророк Олена Володимирівна',
			subject: 'Фортепіано'
		});

		const profileTeachers = extractProfilePrefill({
			teachers: ['iryna-ovcharenko']
		}).teachers;
		expect(profileTeachers?.[0]).toEqual({
			id: 'iryna-ovcharenko',
			name: 'Овчаренко Ірина Григоріївна',
			subject: 'Вокал'
		});
	});

	it('скидає застарілі поля при переході до нового випускника або ручного вводу', () => {
		const qf = new QuestionnaireForm();
		qf.existingGraduateId = 'old-id';
		qf.name = 'Попередній Випускник';
		qf.plays = [{ year: 2010, title: '«Цибуліно»', role: 'Кінь' }];
		qf.instagram = 'https://instagram.com/old';
		qf.teachers = [{ id: 'olena-prorok', name: 'Пророк Олена Володимирівна', subject: 'Фортепіано' }];

		qf.graduationYear = 2022;
		qf.startNewPerson();

		expect(qf.existingGraduateId).toBeUndefined();
		expect(qf.name).toBe('');
		expect(qf.plays).toEqual([]);
		expect(qf.instagram).toBe('');
		expect(qf.teachers).toEqual([]);
		expect(qf.graduationYear).toBe(2022);
	});

	it('валідує рік вступу (<= 15 років до випуску), малий nickname і дії над існуючими аватарками', () => {
		expect(
			GraduateSubmissionSchema.safeParse({
				variant: 'graduate',
				name: 'Ольга Іванова',
				departments: ['theatre'],
				graduationYear: 2012,
				enrollmentYear: 2014
			}).success
		).toBe(false);

		expect(
			GraduateSubmissionSchema.safeParse({
				variant: 'graduate',
				name: 'Ольга Іванова',
				departments: ['theatre'],
				graduationYear: 2012,
				enrollmentYear: 1996
			}).success
		).toBe(false);

		expect(
			GraduateSubmissionSchema.safeParse({
				variant: 'graduate',
				name: 'Петро Іванов',
				departments: ['theatre'],
				graduationYear: 1996,
				enrollmentYear: 1981
			}).success
		).toBe(true);

		expect(
			validateStructuredForm({
				variant: 'graduate',
				name: 'Ольга Іванова',
				departments: ['theatre'],
				graduationYear: 2012,
				enrollmentYear: 2006,
				nickname: 'Olena',
				photoUrl: 'https://example.com/a.jpg'
			})?.step
		).toBe(2);

		expect(
			validateStructuredForm({
				variant: 'graduate',
				name: 'Ольга Іванова',
				departments: ['theatre'],
				graduationYear: 2012,
				existingAvatarActions: [{ url: '/graduates/olga-192.webp', isPrimary: true, action: 'keep' }]
			})
		).toBeNull();

		expect(
			validateStructuredForm({
				variant: 'graduate',
				name: 'Ольга Іванова',
				departments: ['theatre'],
				graduationYear: 2012,
				existingAvatarActions: [{ url: '/graduates/olga-192.webp', isPrimary: true, action: 'replace' }]
			})?.step
		).toBe(3);

		expect(
			validateStructuredForm({
				variant: 'graduate',
				name: 'Ольга Іванова',
				departments: ['theatre'],
				graduationYear: 2012,
				existingAvatarActions: [{ url: '/graduates/olga-192.webp', isPrimary: true, action: 'remove' }]
			})
		).toBeNull();

		const pre = extractIndexPrefill(
			{
				id: 'test-grad',
				slug: 'test-grad',
				name: 'Тест Випускник',
				graduationYear: 2020,
				departments: ['theatre'],
				hasPhoto: true,
				photoCount: 2
			},
			'graduate'
		);
		expect(pre.existingAvatarActions.map((a) => a.url)).toEqual([
			'/graduates/test-grad-192.webp',
			'/graduates/test-grad-2-192.webp'
		]);

		const qf = new QuestionnaireForm();
		qf.step = 2;
		expect(qf.goToStep(3, 'graduate')).toBe(false);
		expect(qf.step).toBe(2);
		qf.name = 'Ольга Іванова';
		qf.graduationYear = 2012;
		expect(qf.goToStep(3, 'graduate')).toBe(true);
		expect(qf.step).toBe(3);
		expect(qf.goToStep(4, 'graduate')).toBe(false);
		expect(qf.step).toBe(3);
		qf.avatarViaMessenger = true;
		expect(qf.goToStep(4, 'graduate')).toBe(true);
		expect(qf.step).toBe(4);
	});

	it('підказує вистави випускного року без майбутніх, але перемикається на введений рік і враховує групу/відділення', () => {
		const grad2012 = suggestPlays({ query: '', filterYear: null, activeYear: 2012, variant: 'graduate' });
		expect(grad2012.length).toBeGreaterThan(0);
		expect(grad2012.every((p) => p.year <= 2012)).toBe(true);
		expect(grad2012[0].year).toBe(2012);

		const filtered2022 = suggestPlays({ query: '', filterYear: 2022, activeYear: 2012, variant: 'graduate' });
		expect(filtered2022.length).toBeGreaterThan(0);
		expect(filtered2022.every((p) => p.year === 2022)).toBe(true);

		const student2023 = suggestPlays({ query: '', filterYear: null, activeYear: 2023, variant: 'student' });
		expect(student2023.every((p) => p.year >= 2023)).toBe(true);

		expect(suggestNickname('Олена Петренко')).toBe('olena-petrenko');
		expect(Math.min(...getAvailableYears('student'))).toBeGreaterThanOrEqual(new Date().getFullYear() - 10);
		expect(suggestGroups('', null, 'student')[0]?.isCurrent).toBe(true);
		expect(suggestMasters('', { variant: 'student', departments: ['art'] })[0]?.departments).toContain('art');
		expect(suggestTeachers('', { variant: 'student', departments: ['music'] })[0]?.departments).toContain('music');
	});

	it('не запитує JSON анкети з мережі, якщо у випускника немає profileSize', async () => {
		const res = await loadPersonProfilePrefill(
			{
				id: 'diana-domanska',
				slug: 'diana-domanska',
				name: 'Діана Доманська',
				graduationYear: 2026,
				departments: ['theatre']
			},
			'graduate'
		);
		expect(res).toBeNull();
		expect(
			buildExistingAvatarDecisions({ slug: 'diana-domanska' })
		).toEqual([]);
	});

	it('не додає rawText у структурований payload і валідує поля кроків 4–6 дружніми повідомленнями', () => {
		const baseInput = {
			variant: 'graduate' as const,
			mode: 'step' as const,
			rawText: 'Старий текст із вкладки месенджера',
			name: 'Ольга Іванова',
			departments: ['theatre' as const],
			graduationYear: 2012,
			enrollmentYear: 2006,
			facebook: '',
			instagram: '',
			youtube: '',
			extraSocials: [],
			photoUrl: 'https://example.com/a.jpg',
			avatarViaMessenger: false,
			extraAvatars: [],
			galleryPhotos: [],
			extraPhotoUrl: '',
			contact: '',
			nickname: '',
			plays: [],
			playsRaw: '',
			bio: '',
			groups: [],
			masters: [],
			teachers: [],
			extra: '',
			applicantNote: ''
		};

		expect(buildSubmissionPayload(baseInput).rawText).toBeUndefined();
		expect(buildSubmissionPayload({ ...baseInput, mode: 'text' }).rawText).toBe(
			'Старий текст із вкладки месенджера'
		);

		const badPlay = validateStructuredForm(
			baseInput,
			{ ...baseInput, plays: [{ title: '«Тест»', year: 1800 }] }
		);
		expect(badPlay?.step).toBe(5);

		const longBio = validateStructuredForm(
			baseInput,
			{ ...baseInput, bio: 'а'.repeat(4001) }
		);
		expect(longBio?.step).toBe(6);

		expect(formatSubmissionDate({ seconds: 1700000000 })).not.toBe('');
		expect(formatSubmissionDate(null)).toBe('');
	});

	it('рекурсивно прибирає undefined/порожні рядки в масивах та не генерує undefined-ключів у префілі', async () => {
		const prefilled = extractProfilePrefill({
			plays: [{ year: 2020, text: '«Вистава без ролі й id»' }]
		});
		const play = prefilled.plays?.[0];
		expect(play).toBeDefined();
		expect(Object.prototype.hasOwnProperty.call(play, 'playId')).toBe(false);
		expect(Object.prototype.hasOwnProperty.call(play, 'role')).toBe(false);

		const cleaned = stripEmpty({
			name: 'Ольга Іванова',
			graduationYear: null,
			plays: [{ year: null, title: '«Тест»', playId: undefined, role: '   ' }],
			teachers: [{ name: 'Майстер', subject: undefined }],
			existingAvatarActions: [{ url: '/graduates/test-192.webp', isPrimary: false, action: 'keep', replacementUrl: undefined }]
		});

		expect(cleaned.graduationYear).toBeNull();
		const plays = cleaned.plays as Array<Record<string, unknown>>;
		expect(plays[0].year).toBeNull();
		expect(Object.prototype.hasOwnProperty.call(plays[0], 'playId')).toBe(false);
		expect(Object.prototype.hasOwnProperty.call(plays[0], 'role')).toBe(false);

		const teachers = cleaned.teachers as Array<Record<string, unknown>>;
		expect(Object.prototype.hasOwnProperty.call(teachers[0], 'subject')).toBe(false);

		const avatars = cleaned.existingAvatarActions as Array<Record<string, unknown>>;
		expect(avatars[0].isPrimary).toBe(false);
		expect(Object.prototype.hasOwnProperty.call(avatars[0], 'replacementUrl')).toBe(false);
	});

	it('валідує довжини посилань/тексту дружніми повідомленнями та розбиває предмети в JSON-експорті', async () => {
		const longSocial = validateStructuredForm({
			variant: 'graduate',
			name: 'Ольга Іванова',
			departments: ['theatre'],
			graduationYear: 2012,
			enrollmentYear: 2006,
			nickname: '',
			instagram: 'https://instagram.com/' + 'a'.repeat(500),
			photoUrl: 'https://example.com/a.jpg',
			avatarViaMessenger: false
		});
		expect(longSocial?.step).toBe(2);

		const floatYear = validateStructuredForm({
			variant: 'graduate',
			name: 'Ольга Іванова',
			departments: ['theatre'],
			graduationYear: 2012.5,
			enrollmentYear: 2006,
			nickname: '',
			photoUrl: 'https://example.com/a.jpg',
			avatarViaMessenger: false
		});
		expect(floatYear?.step).toBe(2);

		const qf = new QuestionnaireForm();
		qf.rawText = 'а'.repeat(12001);
		await qf.submitText('graduate', () => {});
		expect(qf.errorMsg).toContain('12000');

		const sub = GraduateSubmissionSchema.parse({
			variant: 'graduate',
			name: 'Юліана Тимонова',
			departments: ['theatre'],
			groups: ['Пріколісти', 'Нова невідома група'],
			teachers: [{ id: 'olena-prorok', name: 'Пророк Олена Володимирівна', subject: 'Фортепіано, Сольфеджіо' }]
		});
		const json = JSON.parse(formatSubmissionAsProfileJson(sub));
		expect(json.teachers[0].subjects).toEqual(['Фортепіано', 'Сольфеджіо']);
		expect(json.unlinkedGroups).toEqual(['Нова невідома група']);
	});

	it('блокує перехід або відправку при незафіксованому тексті на кроках 4 і 5', async () => {
		const qf = new QuestionnaireForm();
		qf.name = 'Ольга Іванова';
		qf.graduationYear = 2012;
		qf.avatarViaMessenger = true;
		qf.step = 4;
		qf.pendingStep4 = 'У полі групи залишився недоданий текст';
		expect(qf.goToStep(5, 'graduate')).toBe(false);
		expect(qf.step).toBe(4);
		expect(qf.errorMsg).toContain('групи');

		qf.pendingStep4 = null;
		expect(qf.goToStep(5, 'graduate')).toBe(true);
		expect(qf.step).toBe(5);

		qf.pendingStep5 = 'У полі вистави залишився недоданий текст';
		await qf.submitStructured('graduate', () => {});
		expect(qf.errorMsg).toContain('вистави');
	});

	it('підтримує applicantNote у схемі, валідації та текстовому форматуванні', () => {
		const valid = GraduateSubmissionSchema.parse({
			variant: 'student',
			name: 'Олена Шевченко',
			departments: ['theatre'],
			applicantNote: 'Будь ласка, візьміть фото з вистави 2025'
		});
		expect(valid.applicantNote).toBe('Будь ласка, візьміть фото з вистави 2025');
		expect(formatSubmissionAsText(valid)).toContain('Примітка для модератора:\nБудь ласка, візьміть фото з вистави 2025');

		const tooLongNote = validateStructuredForm(
			{
				variant: 'student',
				name: 'Олена Шевченко',
				departments: ['theatre'],
				photoUrl: 'https://example.com/a.jpg',
				avatarViaMessenger: false
			},
			{ applicantNote: 'а'.repeat(2001) }
		);
		expect(tooLongNote?.step).toBe(6);
	});

	it('оновлює згенерований шаблон месенджера при поверненні з форми, але береже ручні правки', async () => {
		const qf = new QuestionnaireForm();
		qf.name = 'Перше Імʼя';
		await qf.openMessengerMode('student');
		expect(qf.rawText).toContain('Перше Імʼя');

		qf.mode = 'step';
		qf.name = 'Оновлене Імʼя';
		await qf.openMessengerMode('student');
		expect(qf.rawText).toContain('Оновлене Імʼя');

		qf.rawText += '\nМоя ручна примітка';
		qf.mode = 'step';
		qf.name = 'Третє Імʼя';
		await qf.openMessengerMode('student');
		expect(qf.rawText).toContain('Моя ручна примітка');
		expect(qf.rawText).not.toContain('Третє Імʼя');
	});

	it('узгоджує доступ до заявок у UI із правилами Firestore (включно з legacy canEdit)', () => {
		expect(canManageSubmissions(null, 'teatralo4ka')).toBe(false);
		expect(canManageSubmissions({ isSuperAdmin: true, projects: {} }, 'teatralo4ka')).toBe(true);
		expect(
			canManageSubmissions(
				{
					projects: {
						teatralo4ka: {
							role: 'moderator',
							permissions: {
								canCreateArticles: false,
								canEditArticles: false,
								canDeleteArticles: false,
								canCreatePages: false,
								canEditPages: false,
								canDeletePages: false,
								canManageUsers: false,
								canManageSettings: false,
								canEdit: true
							} as never
						}
					}
				},
				'teatralo4ka'
			)
		).toBe(true);
		expect(
			canManageSubmissions(
				{
					projects: {
						inshaskola: {
							role: 'admin',
							permissions: {
								canCreateArticles: true,
								canEditArticles: true,
								canDeleteArticles: true,
								canCreatePages: true,
								canEditPages: true,
								canDeletePages: true,
								canManageUsers: true,
								canManageSettings: true
							}
						}
					}
				},
				'teatralo4ka'
			)
		).toBe(false);
	});

	it('предзаповнює переданого випускника поверх чужої чернетки й розпізнає власну чернетку', () => {
		const target = {
			id: 'danylo-olenin',
			slug: 'DansComic87',
			name: 'Данило Оленін',
			graduationYear: 2021,
			graduationYears: [2018, 2021],
			departments: ['art' as const, 'theatre' as const],
			masters: [{ id: 'vira-kurova' }, { id: 'svitlana-ryskina' }]
		};

		const pre = extractIndexPrefill(target, 'graduate');
		expect(pre.nickname).toBe('danscomic87');
		expect(pre.graduationYear).toBe(2021);
		expect(pre.departments).toEqual(['art', 'theatre']);

		const wrongDraft = JSON.stringify({
			existingGraduateId: 'olha-poliakova',
			name: 'Ольга Полякова',
			graduationYear: 2014
		});
		expect(isDraftForPerson(wrongDraft, target.id)).toBe(false);

		const qf1 = new QuestionnaireForm();
		void qf1.pickExistingPerson(target, 'graduate', { immediateStep2: true });
		expect(qf1.existingGraduateId).toBe('danylo-olenin');
		expect(qf1.name).toBe('Данило Оленін');
		expect(qf1.graduationYear).toBe(2021);
		expect(qf1.nickname).toBe('danscomic87');
		expect(qf1.departments).toEqual(['art', 'theatre']);
		expect(qf1.step).toBe(2);

		const sameDraft = JSON.stringify({
			existingGraduateId: 'danylo-olenin',
			name: 'Данило Оленін',
			graduationYear: 2021,
			contact: '+380991112233'
		});
		expect(isDraftForPerson(sameDraft, target.id)).toBe(true);
		const qf2 = new QuestionnaireForm();
		qf2.restoreDraft(sameDraft, 'graduate');
		expect(qf2.existingGraduateId).toBe('danylo-olenin');
		expect(qf2.contact).toBe('+380991112233');
	});
});

describe('списки анкети в базі', () => {
	const data = { name: 'Тест', plays: [{ title: 'Вій', year: 2020 }], groups: ['Перша'] };

	it('лежать рядками й читаються назад тими самими', () => {
		const packed = packSubmissionLists(data);
		expect(packed.plays).toEqual(['{"title":"Вій","year":2020}']);
		expect(packed.groups).toEqual(['Перша']);
		expect(unpackSubmissionLists(packed)).toEqual(data);
	});

	it('анкета, подана раніше мапами, читається без змін', () => {
		expect(unpackSubmissionLists(data)).toEqual(data);
	});

	it('зіпсований рядок доходить до схеми, а не роняє перелік', () => {
		expect(unpackSubmissionLists({ plays: ['{'] })).toEqual({ plays: ['{'] });
	});
});
