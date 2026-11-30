import { z } from 'zod';

export const SUBMISSION_VARIANTS = ['graduate', 'student'] as const;
export type SubmissionVariant = (typeof SUBMISSION_VARIANTS)[number];

export const SUBMISSION_STATUSES = ['new', 'approved', 'rejected'] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const SUBMISSION_DEPARTMENTS = ['theatre', 'art', 'music', 'vocal'] as const;
export type SubmissionDepartment = (typeof SUBMISSION_DEPARTMENTS)[number];

export const MAX_EXTRA_AVATARS = 8;
export const MAX_GALLERY_PHOTOS = 64;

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
	year: z.number().int().min(1992).max(2035).nullable().optional(),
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
		graduationYear: z.number().int().min(1996).max(2035).nullable().optional(),
		enrollmentYear: z.number().int().min(1980).max(2035).nullable().optional(),
		facebook: z.string().trim().max(500).optional(),
		instagram: z.string().trim().max(500).optional(),
		youtube: z.string().trim().max(500).optional(),
		extraSocials: z.array(SubmissionSocialEntrySchema).max(10).optional(),
		photoUrl: z.string().trim().max(500).optional(),
		avatarViaMessenger: z.boolean().optional(),
		existingAvatarActions: z.array(SubmissionExistingAvatarDecisionSchema).max(12).optional(),
		extraAvatars: z.array(z.string().trim().min(1).max(500)).max(MAX_EXTRA_AVATARS).optional(),
		galleryPhotos: z.array(z.string().trim().min(1).max(500)).max(MAX_GALLERY_PHOTOS).optional(),
		extraPhotoUrl: z.string().trim().max(500).optional(),
		contact: z.string().trim().max(120).optional(),
		nickname: z.string().trim().max(80).optional(),
		plays: z.array(SubmissionPlayEntrySchema).max(40).optional(),
		playsRaw: z.string().trim().max(4000).optional(),
		bio: z.string().trim().max(4000).optional(),
		groups: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
		masters: z.array(SubmissionMasterEntrySchema).max(15).optional(),
		teachers: z.array(SubmissionTeacherEntrySchema).max(30).optional(),
		extra: z.string().trim().max(3000).optional(),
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
			} else if (data.graduationYear - data.enrollmentYear > 15) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['enrollmentYear'],
					message: 'Різниця між роком вступу і випуску не може перевищувати 15 років'
				});
			}
		}
	});

export type GraduateSubmission = z.infer<typeof GraduateSubmissionSchema>;
