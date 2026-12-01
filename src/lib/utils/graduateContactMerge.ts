import {
	GraduateContactSchema,
	withGraduateContactDefaults,
	type ContactSource,
	type GraduateContact
} from '$lib/schemas/graduateContacts';

export interface SaveGraduateContactInput {
	existingId?: string;
	graduateId?: string;
	name: string;
	phones: string[];
	hiddenTelegramPhones?: string[];
	telegrams: string[];
	note?: string;
	source?: ContactSource;
}

function defaultUniqueSuffix(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID().slice(0, 8);
	}
	return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Будує ідентифікатор документа контакту:
 * - для прив'язаних до профілю випускників — `graduateId` (O(1) читання з картки);
 * - для вже існуючого незіставленого запису — зберігає попередній `unlinked_*` ID;
 * - для нового незіставленого запису — додає унікальний суфікс, щоб тезки не перезаписували одне одного.
 */
export function buildContactDocId(
	input: Pick<SaveGraduateContactInput, 'graduateId' | 'existingId' | 'name'>,
	uniqueSuffix: () => string = defaultUniqueSuffix
): string {
	if (input.graduateId?.trim()) return input.graduateId.trim();
	if (input.existingId?.trim() && input.existingId.startsWith('unlinked_')) return input.existingId;
	const slug = input.name
		.trim()
		.toLowerCase()
		.replace(/[^a-zа-яіїєґ0-9]+/gi, '-')
		.replace(/^-|-$/g, '')
		.slice(0, 50);
	return `unlinked_${slug || 'contact'}_${uniqueSuffix()}`;
}

/**
 * Об'єднує два записи одного контакту без втрати телефонів, прихованих Telegram-кнопок,
 * підтверджених хендлів і наявних приміток.
 */
export function mergeContactInputs(
	existing: Pick<GraduateContact, 'phones' | 'hiddenTelegramPhones' | 'telegrams' | 'note'>,
	incoming: SaveGraduateContactInput
): SaveGraduateContactInput {
	const phones = [...new Set([...existing.phones, ...incoming.phones])];
	const hiddenTelegramPhones = [
		...new Set([...existing.hiddenTelegramPhones, ...(incoming.hiddenTelegramPhones ?? [])])
	];
	const existingTgLower = new Set(existing.telegrams.map((t) => t.toLowerCase()));
	const telegrams = [
		...existing.telegrams,
		...incoming.telegrams.filter((t) => !existingTgLower.has(t.toLowerCase()))
	];

	const incomingNote = incoming.note?.trim() ?? '';
	const existingNote = existing.note?.trim() ?? '';
	let note = existingNote;
	if (incomingNote) {
		if (!existingNote) note = incomingNote;
		else if (!existingNote.includes(incomingNote)) note = `${existingNote}; ${incomingNote}`;
	}

	return {
		...incoming,
		phones,
		hiddenTelegramPhones,
		telegrams,
		note
	};
}

/** Валідує й нормалізує контакт перед записом у Firestore. */
export function prepareValidatedContact(
	targetId: string,
	input: SaveGraduateContactInput
): GraduateContact {
	const graduateId = input.graduateId?.trim() || '';
	const phones = [...new Set(input.phones.map((p) => p.trim()).filter(Boolean))];
	const phoneSet = new Set(phones);
	const hiddenTelegramPhones = [
		...new Set((input.hiddenTelegramPhones ?? []).map((p) => p.trim()).filter((p) => phoneSet.has(p)))
	];
	const seenTg = new Set<string>();
	const telegrams: string[] = [];
	for (const raw of input.telegrams) {
		const clean = raw.replace(/^@+/, '').trim();
		if (!clean) continue;
		const key = clean.toLowerCase();
		if (seenTg.has(key)) continue;
		seenTg.add(key);
		telegrams.push(clean);
	}

	const parsed = GraduateContactSchema.parse({
		id: targetId,
		graduateId,
		name: input.name.trim(),
		phones,
		hiddenTelegramPhones,
		telegrams,
		note: input.note?.trim() ?? '',
		source: input.source ?? 'manual'
	});

	return {
		...withGraduateContactDefaults(parsed),
		id: targetId
	};
}
