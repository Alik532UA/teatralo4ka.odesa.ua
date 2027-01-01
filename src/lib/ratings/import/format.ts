import { z } from 'zod';
import { departmentSchema, groupKindSchema, lessonsPerWeekSchema } from '../schemas/index.ts';

/**
 * Формат файлу імпорту складу школи. Файл зазвичай складає AI-агент, тож схеми
 * суворі: невідоме поле (`lastname` замість `last`) — помилка, а не тиха втрата.
 */

export const IMPORT_FORMAT = 'otsh-ratings-import';
export const IMPORT_VERSION = 1;

const text = (max: number) => z.string().trim().min(1).max(max);

const docId = z
	.string()
	.trim()
	.min(1)
	.max(80)
	.refine((v) => !/[\\/]/.test(v) && v !== '.' && v !== '..' && !/^__.*__$/.test(v), {
		message: 'недопустимий ідентифікатор'
	});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'дата має бути у форматі РРРР-ММ-ДД');

const semester = z
	.object({ start: isoDate, end: isoDate, deadline: isoDate.nullable().optional() })
	.strict();

export const importSubjectSchema = z
	.object({
		key: z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,39}$/, 'ключ предмета — латиниця без пробілів'),
		title: text(120),
		short: text(40).optional(),
		kind: z.enum(['group', 'slotIndSpeech', 'slotElective']).optional(),
		order: z.number().int().min(0).max(1000).optional()
	})
	.strict();

export const importTeacherSchema = z
	.object({
		id: docId.optional(),
		name: text(160),
		shortName: text(80).optional(),
		subjects: z.array(text(120)).max(40).optional()
	})
	.strict();

export const importStudentSchema = z
	.object({
		id: docId.optional(),
		name: text(160).optional(),
		last: text(80).optional(),
		first: text(80).optional(),
		no: z.number().int().min(1).max(500).optional(),
		status: z.enum(['active', 'left']).optional()
	})
	.strict();

export const importGroupSchema = z
	.object({
		code: text(32).refine((v) => !/[\\/]/.test(v), { message: 'код групи не може містити / або \\' }),
		department: departmentSchema.optional(),
		kind: groupKindSchema.optional(),
		masterTeacherIds: z.array(text(160)).max(10).optional(),
		subjects: z
			.array(z.object({ key: text(120), lessonsPerWeek: lessonsPerWeekSchema.optional() }).strict())
			.max(40)
			.optional(),
		slots: z.object({ indSpeech: z.boolean().optional(), elective: z.boolean().optional() }).strict().optional(),
		students: z.array(importStudentSchema).max(60).optional()
	})
	.strict();

export const importAssignmentSchema = z
	.object({ teacher: text(160), group: text(32), subject: text(120) })
	.strict();

export const importFileSchema = z
	.object({
		format: z.literal(IMPORT_FORMAT),
		version: z.literal(IMPORT_VERSION),
		yearId: z.string().regex(/^\d{4}-\d{4}$/, 'навчальний рік має вигляд 2026-2027'),
		year: z
			.object({
				semesters: z.object({ '1': semester, '2': semester }).strict(),
				naThreshold: z.number().int().min(1).max(12).optional()
			})
			.strict()
			.optional(),
		subjects: z.array(importSubjectSchema).max(100).optional(),
		teachers: z.array(importTeacherSchema).max(300).optional(),
		groups: z.array(importGroupSchema).max(100).optional(),
		assignments: z.array(importAssignmentSchema).max(2000).optional()
	})
	.strict();

export type ImportFile = z.infer<typeof importFileSchema>;

/** Розбір файлу: або дані, або перелік помилок людською мовою з місцем у файлі. */
export function parseImportFile(raw: unknown): { data: ImportFile; errors: [] } | { data: null; errors: string[] } {
	const parsed = importFileSchema.safeParse(raw);
	if (parsed.success) return { data: parsed.data, errors: [] };
	const errors = parsed.error.issues.slice(0, 50).map((issue) => {
		const path = issue.path
			.map((p) => (typeof p === 'number' ? `[${p}]` : `.${String(p)}`))
			.join('')
			.replace(/^\./, '');
		const message =
			issue.code === 'unrecognized_keys'
				? `невідоме поле: ${issue.keys.join(', ')}`
				: issue.code === 'invalid_type'
					? 'поле відсутнє або має невірний тип'
					: issue.message;
		return `${path || 'файл'}: ${message}`;
	});
	return { data: null, errors };
}
