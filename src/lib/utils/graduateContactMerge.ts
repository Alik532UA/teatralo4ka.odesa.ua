import {
	GraduateContactSchema,
	withGraduateContactDefaults,
	type ContactEntityType,
	type ContactSource,
	type GraduateContact
} from '$lib/schemas/graduateContacts';
import { normalizePhoneNumber, normalizeTelegramHandle } from './contactLinks';

export interface SaveGraduateContactInput {
	existingId?: string;
	graduateId?: string;
	entityType?: ContactEntityType;
	entityId?: string;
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
 * - для інших сутностей (`master`, `expert`, `friend`) — `${entityType}:${entityId}`;
 * - для вже існуючого незіставленого запису — зберігає попередній `unlinked_*` ID;
 * - для нового незіставленого запису — додає унікальний суфікс, щоб тезки не перезаписували одне одного.
 */
export function buildContactDocId(
	input: Pick<SaveGraduateContactInput, 'graduateId' | 'entityType' | 'entityId' | 'existingId' | 'name'>,
	uniqueSuffix: () => string = defaultUniqueSuffix
): string {
	const entityId = input.entityId?.trim();
	if (input.entityType && entityId) {
		return input.entityType === 'graduate' ? entityId : `${input.entityType}:${entityId}`;
	}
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
	const rawEntityId = input.entityId?.trim() || '';
	const rawGradId = input.graduateId?.trim() || '';
	const entityType: ContactEntityType | undefined =
		input.entityType && rawEntityId ? input.entityType : rawGradId ? 'graduate' : undefined;
	const entityId = entityType ? (rawEntityId || rawGradId) : '';
	const graduateId = entityType === 'graduate' ? entityId : '';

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
		...(entityType ? { entityType, entityId } : { entityId: '' }),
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

/**
 * Об'єднує чернетку форми з уже збереженим у базі контактом,
 * зберігаючи існуючі номери, приховані Telegram-кнопки, хендли та примітки.
 */
export function mergeDraftWithExisting(
	existing: Pick<GraduateContact, 'phones' | 'hiddenTelegramPhones' | 'telegrams' | 'note'>,
	draft: { phones: string[]; hiddenTelegramPhones: string[]; telegrams: string[]; note: string }
): { phones: { value: string; hideTg: boolean }[]; telegrams: string[]; note: string } {
	const hiddenSet = new Set(existing.hiddenTelegramPhones);
	const draftHidden = new Set(draft.hiddenTelegramPhones);
	const seenPhones = new Set<string>();
	const phones: { value: string; hideTg: boolean }[] = [];
	for (const p of [...draft.phones, ...existing.phones]) {
		if (seenPhones.has(p)) continue;
		seenPhones.add(p);
		phones.push({ value: p, hideTg: draftHidden.has(p) || hiddenSet.has(p) });
	}
	const seenTg = new Set<string>();
	const telegrams: string[] = [];
	for (const tg of [...existing.telegrams, ...draft.telegrams]) {
		const clean = tg.replace(/^@+/, '');
		const key = clean.toLowerCase();
		if (seenTg.has(key)) continue;
		seenTg.add(key);
		telegrams.push(`@${clean}`);
	}
	const existingNote = existing.note?.trim() ?? '';
	const draftNote = draft.note.trim();
	const note =
		existingNote && draftNote && !draftNote.includes(existingNote)
			? `${existingNote}; ${draftNote}`
			: draftNote || existingNote;
	return { phones, telegrams, note };
}

export function splitInputRows<T>(
	rows: T[],
	idx: number,
	raw: string,
	toRow: (v: string, i: number) => T,
	max: number
): T[] | null {
	if (!/[,;\n]/.test(raw)) return null;
	const parts = raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
	if (parts.length <= 1) return null;
	return [...rows.slice(0, idx), ...parts.map(toRow), ...rows.slice(idx + 1)].slice(0, max);
}

export function collectContactChannels(
	phoneRows: readonly { value: string; hideTg: boolean }[],
	telegramRows: readonly { value: string }[]
): { phones: string[]; hiddenTelegramPhones: string[]; telegrams: string[] } {
	const seenPhones = new Set<string>();
	const phones: string[] = [];
	const hiddenTelegramPhones: string[] = [];
	for (const row of phoneRows) {
		const normalized = normalizePhoneNumber(row.value);
		if (!normalized || seenPhones.has(normalized)) continue;
		seenPhones.add(normalized);
		phones.push(normalized);
		if (row.hideTg) hiddenTelegramPhones.push(normalized);
	}
	const seenTg = new Set<string>();
	const telegrams: string[] = [];
	for (const r of telegramRows) {
		const clean = normalizeTelegramHandle(r.value);
		if (!clean) continue;
		const key = clean.toLowerCase();
		if (seenTg.has(key)) continue;
		seenTg.add(key);
		telegrams.push(clean);
	}
	return { phones, hiddenTelegramPhones, telegrams };
}
