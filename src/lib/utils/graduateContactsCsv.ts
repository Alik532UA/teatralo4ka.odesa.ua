import graduatesIndex from '$lib/data/graduates.index.json';
import type { GraduateIndexEntry } from '$lib/data/graduates';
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

const GRADUATES = graduatesIndex as GraduateIndexEntry[];
const BY_ID = new Map(GRADUATES.map((g) => [g.id, g]));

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

const KNOWN_ALIASES: Record<string, string> = {
	'марина вішталюк(суханова)': 'maryna-sukhanova',
	'индичанская александра (морозова)': 'oleksandra-indichanska-morozova',
	'разуменко дима': 'dmytro-rozumenko',
	'долгожив виктория': 'viktoriia-dolhozhyv',
	'рыбакова надежда': 'nadiia-rybakova',
	'ткач мария (лысая )': 'mariia-tkach-lysa',
	'марина перегуд': 'maryna-perehud',
	'антон бабіч': 'anton-babich',
	"дар'я діас валдес": 'daria-dias-valdes-isachkina',
	'кирилл чеканов': 'kyryll-chekanov',
	'камелевська танюха)': 'tetiana-kamelevska',
	'злата скальская': 'zlata-skalska',
	'рыбальченко даниэла': 'daniela-rybalchenko',
	'козлова алёна': 'alona-kozlova',
	'козлова алена': 'alona-kozlova',
	'дария кулиш': 'dariia-kulish',
	'михайлова марія (діденко)': 'mariia-mykhailova-didenko',
	'дарья рыбальченко': 'daria-rybalchenko',
	'женя лысенко': 'yevhen-lysenko',
	"дар'я гуревич": 'dar-ia-hurevych',
	'алла колесник': 'alla-kolesnyk',
	'чалчинська анастасія олегівна': 'anastasiia-chalchynska',
	'колесниченко лиза': 'yelyzaveta-kolesnichenko',
	'ольга полякова': 'olha-poliakova',
	'кирилл карачебан': 'kyrylo-karacheban',
	'слівка крістіна (співак)': 'kristina-slivka-spivak',
	'oleg vizitey': 'oleh-vizitiei',
	'ославська христя': 'khrystia-oslavska',
	'крістіян/ яновська': 'daria-kristiian',
	'єлизавета широкова': 'yelyzaveta-maliuzhenko',
	'кирил стоянов': 'kyrylo-stoianov',
	"євгенія осадча бур'ян": 'yevheniia-burian',
	'наталя воронюк': 'nataliia-voroniuk'
};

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
	if (id && BY_ID.has(id)) {
		return { graduateId: id, matchKind: 'id', candidates: [] };
	}

	const folded = foldName(name);
	if (folded in KNOWN_ALIASES && BY_ID.has(KNOWN_ALIASES[folded])) {
		return { graduateId: KNOWN_ALIASES[folded], matchKind: 'alias', candidates: [] };
	}

	const exact = GRADUATES.filter((g) => {
		const gn = foldName(g.name);
		if (gn === folded) return true;
		const parts = gn.split(' ');
		return parts.length === 2 && `${parts[1]} ${parts[0]}` === folded;
	});
	if (exact.length === 1) {
		return { graduateId: exact[0].id, matchKind: 'exact', candidates: [] };
	}

	const phon = phoneticFold(name);
	const tokens = phon.split(' ').filter((t) => t.length > 2);
	const tokenMatches = GRADUATES.filter((g) => {
		const gp = phoneticFold(g.name);
		return tokens.length > 0 && tokens.every((t) => gp.includes(t));
	});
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
		const grad = match.graduateId ? BY_ID.get(match.graduateId) : undefined;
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
