import { CONTACT_IMPORT_ALIASES } from '#lib/data/contactImportAliases';
import {
	ALL_PEOPLE,
	getPersonByKey,
	type ContactEntityType,
	type PersonEntry
} from '#lib/data/personLookup';
import type { GraduateContact } from '#lib/schemas/graduateContacts';
import { normalizePhoneNumber, normalizeTelegramHandle, parseContactText } from './contactLinks';

export interface CsvContactDraft {
	key: string;
	rowNumber: number;
	personKey: string;
	entityType?: ContactEntityType;
	entityId?: string;
	graduateId: string;
	name: string;
	csvName: string;
	phones: string[];
	telegrams: string[];
	note: string;
	matchKind: 'id' | 'exact' | 'alias' | 'manual' | 'unmatched';
	candidates: { id: string; name: string; graduationYear: number | null }[];
}

function foldName(raw: string): string {
	return raw
		.trim()
		.toLowerCase()
		.replace(/ґ/g, 'г')
		.replace(/ё/g, 'е')
		.replace(/[’ʼ`]/g, "'")
		.replace(/[-–—]/g, ' ')
		.replace(/\s+/g, ' ');
}

function phoneticFold(raw: string): string {
	return foldName(raw)
		.replace(/кс/g, 'x')
		.replace(/щ/g, 'ш')
		.replace(/ї/g, 'і')
		.replace(/є/g, 'е')
		.replace(/ы/g, 'и')
		.replace(/и/g, 'і')
		.replace(/э/g, 'е');
}

interface SearchIndex {
	byFoldedName: Map<string, PersonEntry[]>;
	phoneticEntries: { entry: PersonEntry; phonetic: string }[];
}

let searchIndexCache: SearchIndex | null = null;

function getSearchIndex(): SearchIndex {
	if (searchIndexCache) return searchIndexCache;
	const byFoldedName = new Map<string, PersonEntry[]>();
	const addKey = (k: string, p: PersonEntry) => {
		const list = byFoldedName.get(k);
		if (list) {
			if (!list.includes(p)) list.push(p);
		} else byFoldedName.set(k, [p]);
	};
	const phoneticEntries: { entry: PersonEntry; phonetic: string }[] = [];

	for (const p of ALL_PEOPLE) {
		for (const rawName of [p.name, p.nameEn].filter((v): v is string => Boolean(v))) {
			const folded = foldName(rawName);
			addKey(folded, p);
			const parts = folded.split(' ');
			if (parts.length === 2) addKey(`${parts[1]} ${parts[0]}`, p);
		}
		phoneticEntries.push({
			entry: p,
			phonetic: phoneticFold([p.name, p.nameEn].filter(Boolean).join(' '))
		});
	}
	searchIndexCache = { byFoldedName, phoneticEntries };
	return searchIndexCache;
}

/** Розбір RFC-4180 CSV із підтримкою лапок і переносів усередині комірок. */
export function parseCsvMatrix(text: string): string[][] {
	const source = text.replace(/^\uFEFF/, '');
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let inQuotes = false;

	for (let i = 0; i < source.length; i++) {
		const ch = source[i];
		if (inQuotes) {
			if (ch === '"' && source[i + 1] === '"') {
				cell += '"';
				i++;
			} else if (ch === '"') inQuotes = false;
			else cell += ch;
			continue;
		}
		if (ch === '"') inQuotes = true;
		else if (ch === ',') {
			row.push(cell);
			cell = '';
		} else if (ch === '\r' || ch === '\n') {
			if (ch === '\r' && source[i + 1] === '\n') i++;
			row.push(cell);
			rows.push(row);
			row = [];
			cell = '';
		} else cell += ch;
	}
	if (cell.length > 0 || row.length > 0) {
		row.push(cell);
		rows.push(row);
	}
	return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

function matchPerson(name: string, explicitId: string): {
	person?: PersonEntry;
	matchKind: CsvContactDraft['matchKind'];
	candidates: CsvContactDraft['candidates'];
} {
	const byId = explicitId ? getPersonByKey(explicitId) : undefined;
	if (byId) return { person: byId, matchKind: 'id', candidates: [] };

	const folded = foldName(name);
	const aliasId = CONTACT_IMPORT_ALIASES[folded];
	const byAlias = aliasId ? getPersonByKey(aliasId) : undefined;
	if (byAlias) return { person: byAlias, matchKind: 'alias', candidates: [] };

	const index = getSearchIndex();
	const exact = index.byFoldedName.get(folded) ?? [];
	if (exact.length === 1) return { person: exact[0], matchKind: 'exact', candidates: [] };

	const phon = phoneticFold(name);
	const tokens = phon.split(' ').filter((t) => t.length > 2);
	const tokenMatches =
		tokens.length > 0
			? index.phoneticEntries
					.filter((item) => tokens.every((t) => item.phonetic.includes(t)))
					.map((item) => item.entry)
			: [];
	if (tokenMatches.length === 1) {
		return { person: tokenMatches[0], matchKind: 'exact', candidates: [] };
	}

	const candidates = [...exact, ...tokenMatches]
		.slice(0, 6)
		.map((p) => ({ id: p.key, name: p.name, graduationYear: p.graduationYear }));
	return { matchKind: 'unmatched', candidates };
}

function stripFormulaGuard(raw: string): string {
	return raw.replace(/^'(?=[=+\-@\t\r])/, '');
}

function splitListField(raw: string, normalizer: (v: string) => string | null): string[] {
	const out: string[] = [];
	for (const part of stripFormulaGuard(raw.trim()).split(/[;\n,]+/)) {
		const n = normalizer(stripFormulaGuard(part.trim()));
		if (n && !out.includes(n)) out.push(n);
	}
	return out;
}

/**
 * Перетворює очищений або сирий Google Forms CSV на підготовлені чернетки
 * для попереднього перегляду й імпорту в Firestore.
 */
export function parseGraduateContactsCsv(text: string): CsvContactDraft[] {
	const matrix = parseCsvMatrix(text);
	if (matrix.length < 2) return [];

	const headers = matrix[0].map((h) => h.trim().toLowerCase());
	const isCleanFormat =
		headers[0] === 'graduateid' || headers[0] === 'personid' || headers.some((h) => h === 'телефони');

	const byKey = new Map<string, CsvContactDraft>();

	for (let rIdx = 1; rIdx < matrix.length; rIdx++) {
		const row = matrix[rIdx];
		const parsed = isCleanFormat
			? {
					rawId: stripFormulaGuard((row[0] ?? '').trim()),
					csvName: stripFormulaGuard((row[1] ?? '').trim()),
					phones: splitListField(row[2] ?? '', normalizePhoneNumber),
					telegrams: splitListField(row[3] ?? '', normalizeTelegramHandle),
					note: stripFormulaGuard((row[4] ?? '').trim())
				}
			: { rawId: '', csvName: (row[0] ?? '').trim(), ...parseContactText(row[2] ?? '') };
		const { rawId, csvName, phones, telegrams, note } = parsed;

		if (!csvName || (phones.length === 0 && telegrams.length === 0)) continue;

		const match = matchPerson(csvName, rawId);
		const person = match.person;
		const key = person?.key || `unmatched:${foldName(csvName)}`;
		const prev = byKey.get(key);
		if (prev) {
			for (const p of phones) if (!prev.phones.includes(p)) prev.phones.push(p);
			for (const tg of telegrams) if (!prev.telegrams.includes(tg)) prev.telegrams.push(tg);
			if (note && !prev.note.includes(note)) prev.note = prev.note ? `${prev.note}; ${note}` : note;
			continue;
		}

		byKey.set(key, {
			key,
			rowNumber: rIdx + 1,
			personKey: person?.key ?? '',
			entityType: person?.entityType,
			entityId: person?.entityId,
			graduateId: person?.graduateId ?? '',
			name: person?.name ?? csvName,
			csvName,
			phones,
			telegrams,
			note,
			matchKind: match.matchKind,
			candidates: match.candidates
		});
	}

	return [...byKey.values()];
}

export const CONTACTS_CSV_HEADERS = ['graduateId', 'name', 'phones', 'telegrams', 'note'] as const;

function csvCell(raw: string): string {
	return /[",\r\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

function guardFormula(raw: string): string {
	return /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
}

type CsvContactRow = Pick<GraduateContact, 'graduateId' | 'name' | 'phones' | 'telegrams' | 'note'> &
	Partial<Pick<GraduateContact, 'entityType' | 'entityId'>>;

/** Серіалізує контакти в UTF-8 CSV (із BOM для Excel), сумісний із `parseGraduateContactsCsv`. */
export function serializeGraduateContactsCsv(contacts: readonly CsvContactRow[]): string {
	const lines = [CONTACTS_CSV_HEADERS.join(',')];
	for (const c of contacts) {
		const idCell =
			c.entityType && c.entityType !== 'graduate' && c.entityId
				? `${c.entityType}:${c.entityId}`
				: (c.graduateId ?? c.entityId ?? '');
		lines.push(
			[
				csvCell(guardFormula(idCell)),
				csvCell(guardFormula(c.name)),
				csvCell(guardFormula(c.phones.join('; '))),
				csvCell(guardFormula(c.telegrams.map((tg) => `@${tg.replace(/^@+/, '')}`).join('; '))),
				csvCell(guardFormula(c.note ?? ''))
			].join(',')
		);
	}
	return `\uFEFF${lines.join('\r\n')}`;
}

/** Генерує CSV-файл контактів та запускає його завантаження у браузері. */
export function downloadGraduateContactsCsv(
	contacts: readonly CsvContactRow[],
	filename = `teatralo4ka-contacts-${new Date().toISOString().slice(0, 10)}.csv`
): void {
	const blob = new Blob([serializeGraduateContactsCsv(contacts)], { type: 'text/csv;charset=utf-8;' });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(url);
}
