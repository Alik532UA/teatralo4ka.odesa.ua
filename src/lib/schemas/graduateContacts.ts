import { z } from 'zod';

export const CONTACT_SOURCES = ['csv', 'submission', 'manual'] as const;
export type ContactSource = (typeof CONTACT_SOURCES)[number];

export const MAX_CONTACT_PHONES = 10;
export const MAX_CONTACT_TELEGRAMS = 10;
export const MAX_CONTACT_NOTE_LENGTH = 1000;

export const GraduateContactSchema = z.object({
	id: z.string().min(1).max(140).optional(),
	graduateId: z.string().trim().max(120).optional(),
	name: z.string().trim().min(1, "Вкажіть ім'я").max(160),
	phones: z.array(z.string().trim().min(1).max(30)).max(MAX_CONTACT_PHONES).default([]),
	hiddenTelegramPhones: z.array(z.string().trim().min(1).max(30)).max(MAX_CONTACT_PHONES).default([]),
	telegrams: z.array(z.string().trim().min(1).max(80)).max(MAX_CONTACT_TELEGRAMS).default([]),
	note: z.string().trim().max(MAX_CONTACT_NOTE_LENGTH).optional(),
	source: z.enum(CONTACT_SOURCES).optional(),
	updatedAt: z.unknown().optional(),
	updatedByUid: z.string().max(128).optional(),
	updatedByEmail: z.string().max(254).optional()
});

export type GraduateContact = z.infer<typeof GraduateContactSchema>;
