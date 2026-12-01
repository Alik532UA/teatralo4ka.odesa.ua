import { CONTACT_IMPORT_ALIASES } from '$lib/data/contactImportAliases';
import { ALL_GRADUATES, getGraduateById } from '$lib/data/graduateLookup';
import type { GraduateIndexEntry } from '$lib/data/graduates';
import type { GraduateContact } from '$lib/schemas/graduateContacts';
import {
	normalizePhoneNumber,
	normalizeTelegramHandle,
	parseContactText
} from './contactLinks';

export interface CsvContactDraft {
	key: string;
	rowNumber: number;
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
	byFoldedName: Map<string, GraduateIndexEntry[]>;
	phoneticEntries: { entry: GraduateIndexEntry; phonetic: string }[];
}

let searchIndexCache: SearchIndex | null = null;

function getSearchIndex(): SearchIndex {
	if (searchIndexCache) return searchIndexCache;
	const byFoldedName = new Map<string, GraduateIndexEntry[]>();
	const addKey = (k: string, g: GraduateIndexEntry) => {
		const list = byFoldedName.get(k);
		if (list) list.push(g);
		else byFoldedName.set(k, [g]);
	};
	const phoneticEntries: { entry: GraduateIndexEntry; phonetic: string }[] = [];

	for (const g of ALL_GRADUATES) {
		const folded = foldName(g.name);
		addKey(folded, g);
		const parts = folded.split(' ');
		if (parts.length === 2) {
			addKey(`${parts[1]} ${parts[0]}`, g);
		}
		phoneticEntries.push({ entry: g, phonetic: phoneticFold(g.name) });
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
			} else if (ch === '"') {
				inQuotes = false;
			} else {
				cell += ch;
			}
			continue;
		}
		if (ch === '"') {
			inQuotes = true;
		} else if (ch === ',') {
			row.push(cell);
			cell = '';
		} else if (ch === '\r') {
			if (source[i + 1] === '\n') i++;
			row.push(cell);
			rows.push(row);
			row = [];
			cell = '';
		} else if (ch === '\n') {
			row.push(cell);
			rows.push(row);
			row = [];
			cell = '';
		} else {
			cell += ch;
		}
	}
	if (cell.length > 0 || row.length > 0) {
		row.push(cell);
		rows.push(row);
	}
	return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

function matchGraduate(name: string, explicitId: string): {
	graduateId: string;
	matchKind: CsvContactDraft['matchKind'];
	candidates: CsvContactDraft['candidates'];
} {
	const id = explicitId.trim();
	if (id && getGraduateById(id)) {
		return { graduateId: id, matchKind: 'id', candidates: [] };
	}

	const folded = foldName(name);
	const aliasId = CONTACT_IMPORT_ALIASES[folded];
	if (aliasId && getGraduateById(aliasId)) {
		return { graduateId: aliasId, matchKind: 'alias', candidates: [] };
	}

	const index = getSearchIndex();
	const exact = index.byFoldedName.get(folded) ?? [];
	if (exact.length === 1) {
		return { graduateId: exact[0].id, matchKind: 'exact', candidates: [] };
	}

	const phon = phoneticFold(name);
	const tokens = phon.split(' ').filter((t) => t.length > 2);
	const tokenMatches =
		tokens.length > 0
			? index.phoneticEntries
					.filter((item) => tokens.every((t) => item.phonetic.includes(t)))
					.map((item) => item.entry)
			: [];
	if (tokenMatches.length === 1) {
		return { graduateId: tokenMatches[0].id, matchKind: 'exact', candidates: [] };
	}

	const candidates = [...exact, ...tokenMatches]
		.slice(0, 6)
		.map((g) => ({ id: g.id, name: g.name, graduationYear: g.graduationYear }));
	return { graduateId: '', matchKind: 'unmatched', candidates };
}

function splitListField(raw: string, normalizer: (v: string) => string | null): string[] {
	const out: string[] = [];
	for (const part of raw.split(/[;\n,]+/)) {
		const n = normalizer(part);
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
		headers[0] === 'graduateid' || headers.some((h) => h === 'телефони');

	const byKey = new Map<string, CsvContactDraft>();

	for (let rIdx = 1; rIdx < matrix.length; rIdx++) {
		const row = matrix[rIdx];
		const parsed = isCleanFormat
			? {
					rawId: (row[0] ?? '').trim(),
					csvName: (row[1] ?? '').trim(),
					phones: splitListField(row[2] ?? '', normalizePhoneNumber),
					telegrams: splitListField(row[3] ?? '', normalizeTelegramHandle),
					note: (row[4] ?? '').trim()
				}
			: {
					rawId: '',
					csvName: (row[0] ?? '').trim(),
					...parseContactText(row[2] ?? '')
				};
		const { rawId, csvName, phones, telegrams, note } = parsed;

		if (!csvName || (phones.length === 0 && telegrams.length === 0)) continue;

		const match = matchGraduate(csvName, rawId);
		const grad = getGraduateById(match.graduateId);
		const key = match.graduateId || `unmatched:${foldName(csvName)}`;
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
			graduateId: match.graduateId,
			name: grad?.name ?? csvName,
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

/** Серіалізує контакти в UTF-8 CSV (із BOM для Excel), сумісний із `parseGraduateContactsCsv`. */
export function serializeGraduateContactsCsv(
	contacts: readonly Pick<GraduateContact, 'graduateId' | 'name' | 'phones' | 'telegrams' | 'note'>[]
): string {
	const lines = [CONTACTS_CSV_HEADERS.join(',')];
	for (const c of contacts) {
		lines.push(
			[
				csvCell(c.graduateId ?? ''),
				csvCell(guardFormula(c.name)),
				csvCell(c.phones.join('; ')),
				csvCell(c.telegrams.map((tg) => `@${tg.replace(/^@+/, '')}`).join('; ')),
				csvCell(guardFormula(c.note ?? ''))
			].join(',')
		);
	}
	return `\uFEFF${lines.join('\r\n')}`;
}

/** Генерує CSV-файл контактів та запускає його завантаження у браузері. */
export function downloadGraduateContactsCsv(
	contacts: readonly Pick<GraduateContact, 'graduateId' | 'name' | 'phones' | 'telegrams' | 'note'>[],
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
