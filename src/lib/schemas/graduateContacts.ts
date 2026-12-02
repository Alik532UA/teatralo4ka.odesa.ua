import { z } from 'zod';

export const CONTACT_SOURCES = ['csv', 'submission', 'manual'] as const;
export type ContactSource = (typeof CONTACT_SOURCES)[number];

export const CONTACT_ENTITY_TYPES = ['graduate', 'master', 'expert', 'friend'] as const;
export type ContactEntityType = (typeof CONTACT_ENTITY_TYPES)[number];

export const MAX_CONTACT_PHONES = 10;
export const MAX_CONTACT_TELEGRAMS = 10;
export const MAX_CONTACT_NOTE_LENGTH = 1000;

/**
 * Схема лише валідує вхідні дані й відкидає непридатне (без `.default()`,
 * щоб типові значення жили в одному місці — `DEFAULT_GRADUATE_CONTACT`).
 */
export const GraduateContactSchema = z.object({
	id: z.string().min(1).max(140).optional(),
	graduateId: z.string().trim().max(120).optional(),
	entityType: z.enum(CONTACT_ENTITY_TYPES).optional(),
	entityId: z.string().trim().max(120).optional(),
	name: z.string().trim().min(1, "Вкажіть ім'я").max(160),
	phones: z.array(z.string().trim().min(1).max(30)).max(MAX_CONTACT_PHONES).optional(),
	hiddenTelegramPhones: z.array(z.string().trim().min(1).max(30)).max(MAX_CONTACT_PHONES).optional(),
	telegrams: z.array(z.string().trim().min(1).max(80)).max(MAX_CONTACT_TELEGRAMS).optional(),
	note: z.string().trim().max(MAX_CONTACT_NOTE_LENGTH).optional(),
	source: z.enum(CONTACT_SOURCES).optional(),
	updatedAt: z.unknown().optional(),
	updatedByUid: z.string().max(128).optional(),
	updatedByEmail: z.string().max(254).optional()
});

export type RawGraduateContact = z.infer<typeof GraduateContactSchema>;

export interface GraduateContact extends Omit<RawGraduateContact, 'phones' | 'hiddenTelegramPhones' | 'telegrams'> {
	phones: string[];
	hiddenTelegramPhones: string[];
	telegrams: string[];
}

export const DEFAULT_GRADUATE_CONTACT_LISTS = {
	phones: [] as string[],
	hiddenTelegramPhones: [] as string[],
	telegrams: [] as string[]
} as const;

export function withGraduateContactDefaults(parsed: RawGraduateContact): GraduateContact {
	return {
		...parsed,
		phones: parsed.phones ?? [...DEFAULT_GRADUATE_CONTACT_LISTS.phones],
		hiddenTelegramPhones: parsed.hiddenTelegramPhones ?? [...DEFAULT_GRADUATE_CONTACT_LISTS.hiddenTelegramPhones],
		telegrams: parsed.telegrams ?? [...DEFAULT_GRADUATE_CONTACT_LISTS.telegrams]
	};
}

export function normalizeGraduateContact(raw: unknown): GraduateContact | null {
	const parsed = GraduateContactSchema.safeParse(raw);
	return parsed.success ? withGraduateContactDefaults(parsed.data) : null;
}
