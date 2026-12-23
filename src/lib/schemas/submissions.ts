import { z } from 'zod';

export const SUBMISSION_VARIANTS = ['graduate', 'student'] as const;
export type SubmissionVariant = (typeof SUBMISSION_VARIANTS)[number];

export const SUBMISSION_STATUSES = ['new', 'approved', 'rejected'] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const SUBMISSION_DEPARTMENTS = ['theatre', 'art', 'music', 'vocal'] as const;
export type SubmissionDepartment = (typeof SUBMISSION_DEPARTMENTS)[number];

export const MAX_EXTRA_AVATARS = 8;
export const MAX_GALLERY_PHOTOS = 64;
export const MAX_EXTRA_SOCIALS = 10;
export const MAX_EXISTING_AVATAR_ACTIONS = 12;
export const MAX_PLAYS = 40;
export const MAX_GROUPS = 20;
export const MAX_MASTERS = 15;
export const MAX_TEACHERS = 30;
export const MAX_URL_LENGTH = 500;
export const MAX_APPLICANT_NOTE_LENGTH = 2000;
export const GRADUATION_YEAR_MIN = 1996;
export const ENROLLMENT_YEAR_MIN = 1981;
export const PLAY_YEAR_MIN = 1992;
export const SCHEMA_YEAR_MAX = 2035;
export const MAX_ENROLLMENT_SPAN = 15;

export const EXISTING_AVATAR_ACTIONS = ['keep', 'replace', 'remove'] as const;
export type ExistingAvatarAction = (typeof EXISTING_AVATAR_ACTIONS)[number];

export const SubmissionExistingAvatarDecisionSchema = z.object({
	url: z.string().trim().min(1).max(500),
	label: z.string().trim().max(120).optional(),
	isPrimary: z.boolean().optional(),
	action: z.enum(EXISTING_AVATAR_ACTIONS),
	replacementUrl: z.string().trim().max(500).optional()
});

export type SubmissionExistingAvatarDecision = z.infer<typeof SubmissionExistingAvatarDecisionSchema>;

export const SubmissionPlayEntrySchema = z.object({
	year: z.number().int().min(PLAY_YEAR_MIN).max(SCHEMA_YEAR_MAX).nullable().optional(),
	playId: z.string().max(120).optional(),
	title: z.string().trim().min(1).max(240),
	role: z.string().trim().max(240).optional()
});

export type SubmissionPlayEntry = z.infer<typeof SubmissionPlayEntrySchema>;

export const SubmissionMasterEntrySchema = z.object({
	id: z.string().max(100).optional(),
	name: z.string().trim().min(1).max(160)
});

export type SubmissionMasterEntry = z.infer<typeof SubmissionMasterEntrySchema>;

export const SubmissionTeacherEntrySchema = z.object({
	id: z.string().max(100).optional(),
	name: z.string().trim().min(1).max(160),
	subject: z.string().trim().max(160).optional()
});

export type SubmissionTeacherEntry = z.infer<typeof SubmissionTeacherEntrySchema>;

export const SubmissionSocialEntrySchema = z.object({
	network: z.string().trim().min(1).max(60),
	url: z.string().trim().min(1).max(500)
});

export type SubmissionSocialEntry = z.infer<typeof SubmissionSocialEntrySchema>;

export const GraduateSubmissionSchema = z
	.object({
		id: z.string().optional(),
		variant: z.enum(SUBMISSION_VARIANTS),
		status: z.enum(SUBMISSION_STATUSES).default('new'),
		mode: z.enum(['step', 'full', 'text']).default('step'),
		rawText: z.string().trim().max(12000).optional(),
		existingGraduateId: z.string().max(100).optional(),
		name: z.string().trim().min(2, "Вкажіть ім'я та прізвище").max(160),
		departments: z.array(z.enum(SUBMISSION_DEPARTMENTS)).min(1, 'Оберіть хоча б одне відділення').max(4),
		graduationYear: z.number().int().min(GRADUATION_YEAR_MIN).max(SCHEMA_YEAR_MAX).nullable().optional(),
		enrollmentYear: z.number().int().min(ENROLLMENT_YEAR_MIN).max(SCHEMA_YEAR_MAX).nullable().optional(),
		facebook: z.string().trim().max(MAX_URL_LENGTH).optional(),
		instagram: z.string().trim().max(MAX_URL_LENGTH).optional(),
		youtube: z.string().trim().max(MAX_URL_LENGTH).optional(),
		extraSocials: z.array(SubmissionSocialEntrySchema).max(MAX_EXTRA_SOCIALS).optional(),
		photoUrl: z.string().trim().max(MAX_URL_LENGTH).optional(),
		avatarViaMessenger: z.boolean().optional(),
		existingAvatarActions: z.array(SubmissionExistingAvatarDecisionSchema).max(MAX_EXISTING_AVATAR_ACTIONS).optional(),
		extraAvatars: z.array(z.string().trim().min(1).max(MAX_URL_LENGTH)).max(MAX_EXTRA_AVATARS).optional(),
		galleryPhotos: z.array(z.string().trim().min(1).max(MAX_URL_LENGTH)).max(MAX_GALLERY_PHOTOS).optional(),
		extraPhotoUrl: z.string().trim().max(MAX_URL_LENGTH).optional(),
		contact: z.string().trim().max(120).optional(),
		nickname: z.string().trim().max(80).optional(),
		plays: z.array(SubmissionPlayEntrySchema).max(MAX_PLAYS).optional(),
		playsRaw: z.string().trim().max(4000).optional(),
		bio: z.string().trim().max(4000).optional(),
		groups: z.array(z.string().trim().min(1).max(160)).max(MAX_GROUPS).optional(),
		masters: z.array(SubmissionMasterEntrySchema).max(MAX_MASTERS).optional(),
		teachers: z.array(SubmissionTeacherEntrySchema).max(MAX_TEACHERS).optional(),
		extra: z.string().trim().max(3000).optional(),
		applicantNote: z.string().trim().max(MAX_APPLICANT_NOTE_LENGTH).optional(),
		// Згоди анкети УЧНЯ. Тут необов’язкові, щоб анкети, подані раніше, читалися
		// в адмінці; обов’язковість тримають форма і `isValidSubmissionCreate`.
		consentSelf: z.boolean().optional(),
		consentParents: z.boolean().optional(),
		moderatorNote: z.string().trim().max(1000).optional(),
		createdAt: z.unknown().optional(),
		updatedAt: z.unknown().optional()
	})
	.superRefine((data, ctx) => {
		if (
			data.variant === 'graduate' &&
			data.graduationYear != null &&
			data.enrollmentYear != null
		) {
			if (data.enrollmentYear >= data.graduationYear) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['enrollmentYear'],
					message: 'Рік вступу має бути меншим за рік випуску'
				});
			} else if (data.graduationYear - data.enrollmentYear > MAX_ENROLLMENT_SPAN) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['enrollmentYear'],
					message: `Різниця між роком вступу і випуску не може перевищувати ${MAX_ENROLLMENT_SPAN} років`
				});
			}
		}
	});

export type GraduateSubmission = z.infer<typeof GraduateSubmissionSchema>;

/** Списки записів: у базі кожен елемент лежить рядком. */
const PACKED_LISTS = ['extraSocials', 'existingAvatarActions', 'plays', 'masters', 'teachers'] as const;

/**
 * Елементи списків — рядками з JSON.
 *
 * Анкета анонімна, тож розмір обмежують лише правила Firestore, а вони вміють
 * порахувати вагу списку одним виразом тільки тоді, коли він складається з рядків.
 */
export function packSubmissionLists(data: Record<string, unknown>): Record<string, unknown> {
	const packed = { ...data };
	for (const key of PACKED_LISTS) {
		const list = packed[key];
		if (Array.isArray(list)) packed[key] = list.map((item) => JSON.stringify(item));
	}
	return packed;
}

/** Зворотне до `packSubmissionLists`. Анкети, подані раніше, мають мапи — їх не чіпає. */
export function unpackSubmissionLists(data: Record<string, unknown>): Record<string, unknown> {
	const unpacked = { ...data };
	for (const key of PACKED_LISTS) {
		const list = unpacked[key];
		if (Array.isArray(list)) unpacked[key] = list.map(parseItem);
	}
	return unpacked;
}

function parseItem(item: unknown): unknown {
	if (typeof item !== 'string') return item;
	try {
		return JSON.parse(item);
	} catch {
		// Не JSON — схема відхилить анкету й назве поле.
		return item;
	}
}
