import { z } from 'zod';
import {
	departmentSchema,
	groupKindSchema,
	groupSubjectSchema
} from '../../../src/lib/ratings/schemas/index.ts';

/** Безпечний ідентифікатор документа Firestore (без `/`, `\`, `.`, `..`, `__.*__`). */
export const safeDocIdSchema = z
	.string()
	.trim()
	.min(1)
	.max(120)
	.refine((v) => !/[\\/]/.test(v) && v !== '.' && v !== '..' && !/^__.*__$/.test(v), {
		message: 'Недопустимий ідентифікатор документа'
	});

/** Валідація оновлення/створення групи в `adminManageGroup`. */
export const groupUpsertSchema = z
	.object({
		id: safeDocIdSchema,
		yearId: safeDocIdSchema.optional(),
		code: z.string().trim().min(1).max(32).optional(),
		department: departmentSchema.optional(),
		kind: groupKindSchema.optional(),
		masterTeacherIds: z.array(safeDocIdSchema).max(10).optional(),
		subjects: z.array(groupSubjectSchema).max(40).optional(),
		slots: z.object({ indSpeech: z.boolean(), elective: z.boolean() }).strict().optional(),
		studentCount: z.number().int().min(0).max(200).optional(),
		readers: z.array(safeDocIdSchema).max(100).optional()
	})
	.strict();

/** Валідація часткового оновлення профілю викладача в `adminSetTeacher`. */
export const teacherPatchSchema = z
	.object({
		displayName: z.string().trim().min(1).max(160).optional(),
		shortName: z.string().trim().min(1).max(80).optional(),
		subjects: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
		active: z.boolean().optional()
	})
	.strict();

/** Валідація налаштувань року/табелів/UI в `adminUpdateSettings`. */
export const yearSettingsPatchSchema = z
	.object({
		naThreshold: z.number().int().min(1).max(12).optional(),
		ui: z.object({ otherSubjects: z.enum(['hidden', 'dimmed']) }).strict().optional(),
		status: z.enum(['active', 'archived']).optional()
	})
	.strict();

export const cardsSettingsPatchSchema = z
	.object({
		director: z.string().trim().min(1).max(120).optional(),
		deputy: z.string().trim().min(1).max(120).optional(),
		includeNA: z.boolean().optional(),
		yearLabel: z.string().trim().min(1).max(40).optional()
	})
	.strict();

export const uiSettingsPatchSchema = z
	.object({
		otherSubjects: z.enum(['hidden', 'dimmed']).optional(),
		currentYearId: z.string().regex(/^\d{4}-\d{4}$/).optional()
	})
	.strict();
