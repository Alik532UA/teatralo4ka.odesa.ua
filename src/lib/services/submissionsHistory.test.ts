import { describe, expect, it } from 'vitest';
import {
	filterAndSortHistory,
	formatHistoryReportText,
	mergeSubmissionsHistory,
	resolvePeriodRange,
	type HistoryItem
} from './submissionsHistory';
import type { GraduateSubmission } from '#lib/schemas/submissions';
import { ALL_GRADUATES } from '#lib/data/graduateLookup';
import {
	initialsOf,
	resolveCourseMasters,
	resolvePersonAvatar,
	summarizeByMaster
} from './submissionsHistoryAvatars';

const SAMPLE: HistoryItem[] = [
	{
		key: 'a1',
		graduateId: 'natalia-voroniuk',
		slug: 'natalia-voroniuk',
		name: 'Наталія Воронюк',
		variant: 'graduate',
		graduationYear: 2005,
		submittedAt: '2026-11-30T18:18:07',
		source: 'forms',
		hasProfile: true
	},
	{
		key: 'a2',
		graduateId: 'yeva-shestaka',
		slug: 'yevachkey',
		name: 'Єва Шестака',
		variant: 'student',
		graduationYear: null,
		submittedAt: '2026-11-13T11:06:23',
		source: 'forms',
		hasProfile: true
	},
	{
		key: 'a3',
		graduateId: 'sofia-chernova',
		slug: 'sofia-chernova',
		name: 'Соф’я Чернова',
		variant: 'graduate',
		graduationYear: 2025,
		submittedAt: '2025-06-07T20:27:19',
		source: 'forms',
		hasProfile: true
	},
	{
		key: 'a4',
		graduateId: 'sofia-chernova',
		slug: 'sofia-chernova',
		name: 'Соф’я Чернова',
		variant: 'graduate',
		graduationYear: 2025,
		submittedAt: '2026-08-29T17:38:50',
		source: 'forms',
		hasProfile: true
	}
];

describe('submissionsHistory', () => {
	it('фільтрує за 30 днями та коректно будує звіт текстом', () => {
		const range = resolvePeriodRange('30d', '', '', new Date('2026-12-02T12:00:00'));
		const list = filterAndSortHistory(SAMPLE, {
			from: range.from,
			to: range.to,
			variant: 'all',
			order: 'desc',
			uniquePeople: false
		});
		expect(list.map((x) => x.name)).toEqual(['Наталія Воронюк', 'Єва Шестака']);
		const txt = formatHistoryReportText(list, range.label);
		expect(txt).toContain('усього: 2');
		expect(txt).toContain('Випускники: 1 · Учні (Планета Творчості): 1');
		expect(txt).toContain('30.11.2026 18:18 — Наталія Воронюк (випуск 2005)');
	});

	it('згортає повторні заповнення при ввімкненому режимі унікальних людей', () => {
		const list = filterAndSortHistory(SAMPLE, {
			from: null,
			to: null,
			variant: 'all',
			order: 'desc',
			uniquePeople: true
		});
		const sofia = list.filter((x) => x.graduateId === 'sofia-chernova');
		expect(sofia).toHaveLength(1);
		expect(sofia[0].submittedAt).toBe('2026-08-29T17:38:50');
	});

	it('об’єднує архів із живими заявками Firestore і не дублює вже перенесені', () => {
		const live: GraduateSubmission[] = [
			{
				id: 'sub1',
				variant: 'graduate',
				status: 'approved',
				name: 'Наталія Воронюк',
				existingGraduateId: 'natalia-voroniuk',
				departments: ['theatre'],
				createdAt: new Date('2026-11-30T18:18:10')
			} as GraduateSubmission,
			{
				id: 'sub2',
				variant: 'graduate',
				status: 'new',
				name: 'Новий Випускник',
				graduationYear: 2024,
				departments: ['theatre'],
				createdAt: new Date('2026-12-01T14:20:00')
			} as GraduateSubmission,
			{
				id: 'sub3',
				variant: 'graduate',
				status: 'rejected',
				name: 'Спам Заявка',
				departments: ['theatre'],
				createdAt: new Date('2026-12-01T15:00:00')
			} as GraduateSubmission
		];

		const merged = mergeSubmissionsHistory(SAMPLE, live);
		expect(merged.some((x) => x.name === 'Новий Випускник')).toBe(true);
		expect(merged.some((x) => x.name === 'Спам Заявка')).toBe(false);
		expect(merged.filter((x) => x.name === 'Наталія Воронюк')).toHaveLength(1);
	});

	it('не мутує вхідний масив staticItems при збагаченні статусом дубліката', () => {
		const frozenStatic = SAMPLE.map((item) => Object.freeze({ ...item }));
		const live: GraduateSubmission[] = [
			{
				id: 'sub-freeze',
				variant: 'graduate',
				status: 'approved',
				name: 'Наталія Воронюк',
				existingGraduateId: 'natalia-voroniuk',
				departments: ['theatre'],
				createdAt: new Date('2026-11-30T18:18:10')
			} as GraduateSubmission
		];

		const merged = mergeSubmissionsHistory(frozenStatic, live);
		expect(merged.find((x) => x.graduateId === 'natalia-voroniuk')?.status).toBe('approved');
		expect(frozenStatic.find((x) => x.graduateId === 'natalia-voroniuk')?.status).toBeUndefined();
	});

	it('розв’язує аватарку випускника, ініціали та майстрів курсу для хронології', () => {
		expect(initialsOf('Наталія Воронюк')).toBe('НВ');
		const realGrad = ALL_GRADUATES.find((g) => g.hasPhoto && (g.masters?.length ?? 0) > 0);
		expect(realGrad).toBeDefined();
		if (!realGrad) return;

		const row: HistoryItem = {
			key: 'real-1',
			graduateId: realGrad.id,
			slug: realGrad.slug,
			name: realGrad.name,
			variant: 'graduate',
			graduationYear: realGrad.graduationYear,
			submittedAt: '2026-12-01T12:00:00',
			source: 'site',
			hasProfile: true
		};

		const avatar = resolvePersonAvatar(row);
		expect(avatar.photoUrl).toContain(`${realGrad.slug}-96.webp`);

		const unknownAvatar = resolvePersonAvatar({ name: 'Аліса' });
		expect(unknownAvatar.photoUrl).toBeUndefined();
		expect(unknownAvatar.initials).toBe('АЛ');

		const masters = resolveCourseMasters(row);
		expect(masters.length).toBeGreaterThan(0);

		const summary = summarizeByMaster([row]);
		expect(summary.length).toBeGreaterThan(0);
		expect(summary[0].count).toBe(1);
	});
});
