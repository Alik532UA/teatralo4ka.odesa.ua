import { z } from 'zod';

/**
 * Zod-схеми межі даних для системи рейтингових оцінок (03, 04).
 *
 * Конвенція репозиторію: схеми лише валідують і відкидають непридатне, не підставляючи типові значення.
 */

/** Рік, який бачать викладачі, доки адмін не зробив поточним інший. */
export const DEFAULT_YEAR_ID = '2026-2027';

/** PIN — лише цифри (D-24): його диктують і набирають з телефона. */
export const PIN_ALPHABET = '0123456789';
export const pinSchema = z
	.string()
	.transform((s) => s.toUpperCase().replace(/[\s-]+/g, ''))
	.refine((s) => s.length === 6 && [...s].every((ch) => PIN_ALPHABET.includes(ch)), {
		message: 'PIN має містити 6 цифр'
	});

export const groupKindSchema = z.enum(['E', 'T']);
export const departmentSchema = z.enum(['E', 'T', 'MT', 'M', 'ART']);
export const lessonsPerWeekSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export const semesterSchema = z.union([z.literal(1), z.literal(2)]);
export const slotTypeSchema = z.enum(['indSpeech', 'elective']);
export const slotStateSchema = z.enum(['active', 'pending', 'rejected']);
export const fieldKeySchema = z.enum(['att', 'beh', 'ctl', 'work']);

export const fieldValueSchema = z.discriminatedUnion('kind', [
	z.object({ kind: z.literal('empty') }).strict(),
	z
		.object({
			kind: z.literal('num'),
			src: z.enum(['missed', 'percent', 'grade']),
			missed: z.number().int().min(0).max(200).optional(),
			percent: z.number().int().min(0).max(100).optional(),
			grade: z.number().int().min(0).max(12).optional()
		})
		.strict()
		.superRefine((v, ctx) => {
			if (v.src === 'missed' && v.missed === undefined) {
				ctx.addIssue({ code: 'custom', message: 'Для src=missed потрібне поле missed' });
			}
			if (v.src === 'percent' && v.percent === undefined) {
				ctx.addIssue({ code: 'custom', message: 'Для src=percent потрібне поле percent' });
			}
			if (v.src === 'grade' && v.grade === undefined) {
				ctx.addIssue({ code: 'custom', message: 'Для src=grade потрібне поле grade' });
			}
		})
]);

export const changeItemSchema = z
	.object({
		cellId: z.string().min(1).max(160),
		sem: semesterSchema,
		field: z.enum(['att', 'beh', 'ctl', 'work', 'na']),
		value: z.union([
			fieldValueSchema,
			z.object({ na: z.boolean() }).strict(),
			z.object({ clear: z.literal(true) }).strict()
		]),
		t: z.number().int().min(0)
	})
	.strict();

export const applyChangesPayloadSchema = z
	.object({
		opId: z.string().min(8).max(80),
		changes: z.array(changeItemSchema).min(1).max(25)
	})
	.strict();

export const loginRosterSchema = z.object({
	teachers: z.array(
		z.object({
			id: z.string().min(1).max(80),
			name: z.string().min(1).max(160)
		})
	)
});

export const yearDocSchema = z.object({
	id: z.string().min(4).max(20),
	status: z.enum(['active', 'archived']),
	semesters: z.object({
		'1': z.object({
			start: z.string(),
			end: z.string(),
			frozen: z.boolean(),
			deadline: z.string().nullable()
		}),
		'2': z.object({
			start: z.string(),
			end: z.string(),
			frozen: z.boolean(),
			deadline: z.string().nullable()
		})
	}),
	naThreshold: z.number().int().min(1).max(12),
	tablesVersion: z.string().min(1),
	calcVersion: z.number().int().min(1),
	ui: z.object({
		otherSubjects: z.enum(['hidden', 'dimmed'])
	})
});

export const teacherDocSchema = z.object({
	id: z.string().min(1).max(80),
	displayName: z.string().min(1).max(160),
	shortName: z.string().min(1).max(80),
	subjects: z.array(z.string()),
	active: z.boolean(),
	hasPin: z.boolean(),
	profileConfirmedAt: z.unknown().nullable()
});

export const groupSubjectSchema = z.object({
	key: z.string().min(1),
	lessonsPerWeek: lessonsPerWeekSchema,
	order: z.number().int().min(0)
});

export const groupDocSchema = z.object({
	id: z.string().min(1),
	yearId: z.string().min(1),
	code: z.string().min(1),
	department: departmentSchema,
	kind: groupKindSchema,
	masterTeacherIds: z.array(z.string()),
	subjects: z.array(groupSubjectSchema),
	slots: z.object({ indSpeech: z.boolean(), elective: z.boolean() }),
	studentCount: z.number().int().min(0),
	readers: z.array(z.string())
});

export const enrollmentDocSchema = z.object({
	yearId: z.string().min(1),
	studentId: z.string().min(1),
	groupId: z.string().min(1),
	no: z.number().int().min(1),
	displayName: z.string().min(1),
	status: z.enum(['active', 'left']),
	slotsConfirmedNone: z.boolean(),
	readers: z.array(z.string())
});

export const storedFieldSchema = z.object({
	src: z.enum(['missed', 'percent', 'grade']),
	missed: z.number().int().min(0).max(200).optional(),
	percent: z.number().int().min(0).max(100).optional(),
	grade: z.number().int().min(0).max(12).optional(),
	t: z.number().int().min(0)
});

export const semesterResultSchema = z.object({
	state: z.enum(['num', 'NA', 'INCOMPLETE']),
	value: z.number().int().min(0).max(12).optional(),
	reason: z.enum(['flag', 'below', 'dash']).optional(),
	inputsCount: z.number().int().min(0)
});

export const semesterCellSchema = z.object({
	na: z.boolean(),
	naUpdatedAt: z.number().int().min(0).optional(),
	att: storedFieldSchema.optional(),
	beh: storedFieldSchema.optional(),
	ctl: storedFieldSchema.optional(),
	work: storedFieldSchema.optional(),
	result: semesterResultSchema
});

export const cellDocSchema = z.object({
	id: z.string().min(1),
	yearId: z.string().min(1),
	groupId: z.string().min(1),
	studentId: z.string().min(1),
	subjectKey: z.string().min(1),
	kind: z.enum(['subject', 'slot']),
	slot: slotTypeSchema.optional(),
	slotIndex: z.number().int().min(1).optional(),
	teacherId: z.string().optional(),
	slotState: slotStateSchema.optional(),
	title: z.string().optional(),
	lessonsPerWeek: lessonsPerWeekSchema,
	readers: z.array(z.string()),
	writers: z.array(z.string()),
	s1: semesterCellSchema.nullable(),
	s2: semesterCellSchema.nullable(),
	final: z.object({ year: z.union([z.number().int().min(0).max(12), z.literal('NA'), z.null()]) }).optional(),
	tv: z.string(),
	calcV: z.number().int().min(1)
});

export const slotStatusDocSchema = z.object({
	yearId: z.string().min(1),
	groupId: z.string().min(1),
	studentId: z.string().min(1),
	slot: slotTypeSchema,
	filled: z.boolean(),
	activeTeacherId: z.string().nullable(),
	activeTeacherName: z.string().nullable(),
	claimants: z.number().int().min(0),
	hasConflict: z.boolean(),
	readers: z.array(z.string())
});

export const conflictDocSchema = z.object({
	id: z.string().min(1),
	yearId: z.string().min(1),
	groupId: z.string().min(1),
	studentId: z.string().min(1),
	slot: slotTypeSchema,
	claimants: z.array(
		z.object({
			teacherId: z.string(),
			name: z.string(),
			cellId: z.string(),
			state: z.enum(['active', 'pending', 'rejected']),
			since: z.unknown()
		})
	),
	state: z.enum(['open', 'resolved']),
	resolution: z
		.object({
			by: z.string(),
			at: z.unknown(),
			decision: z.enum(['keepActive', 'both', 'replace', 'reject']),
			note: z.string()
		})
		.optional()
});


