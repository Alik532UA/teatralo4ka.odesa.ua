import { foldLetters, stripHyphens } from './searchQuery';

export interface HighlightPart {
	text: string;
	match: boolean;
}

const SNIPPET_RADIUS = 60;
export const MIN_QUERY_LENGTH = 2;

export function normalize(value: string): string {
	return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

const WORD_SPLIT = /[^\p{L}\p{N}']+/u;

export function words(value: string): string[] {
	return value.split(WORD_SPLIT).filter(Boolean);
}

/** Markdown у звичайний текст для пошуку без рендеру HTML. */
export function plainTextFromMarkdown(markdown: string): string {
	return markdown
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/`([^`]*)`/g, '$1')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s{0,3}#{1,6}\s+/gm, '')
		.replace(/^\s{0,3}>\s?/gm, '')
		.replace(/^\s{0,3}[-*+]\s+/gm, '')
		.replace(/^\s{0,3}\d+\.\s+/gm, '')
		.replace(/(\*\*|__|\*|_|~~)/g, '')
		.replace(/^\s{0,3}([-*_])\s*(\1\s*){2,}$/gm, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function flexiblePattern(needleNoHyphens: string): RegExp {
	return new RegExp(Array.from(needleNoHyphens).map(escapeRegExp).join('[-‐‑‒–—]*'), 'gu');
}

/** Шукає підрядок напряму, а коли збігу немає — ігнорує внутрішні дефіси («текіла» -> «те-кі-ла»). */
export function findFlexibleMatch(
	folded: string,
	needle: string,
	compactText?: string
): { index: number; length: number } | null {
	const direct = folded.indexOf(needle);
	if (direct >= 0) return { index: direct, length: needle.length };

	const plain = stripHyphens(needle);
	if (plain.length < MIN_QUERY_LENGTH) return null;
	if (compactText !== undefined && !compactText.includes(plain)) return null;

	const match = flexiblePattern(plain).exec(folded);
	return match ? { index: match.index, length: match[0].length } : null;
}

/** Фрагмент навколо збігу, обрізаний по межах слів без висячих роздільників. */
export function buildSnippet(text: string, at: number, queryLength: number): string {
	const from = Math.max(0, at - SNIPPET_RADIUS);
	const to = Math.min(text.length, at + queryLength + SNIPPET_RADIUS);

	let start = from;
	if (from > 0) {
		const space = text.indexOf(' ', from);
		if (space >= 0 && space < at) start = space + 1;
	}

	let end = to;
	if (to < text.length) {
		const space = text.lastIndexOf(' ', to);
		if (space > at + queryLength) end = space;
	}

	let slice = text.slice(start, end);
	if (start > 0) slice = slice.replace(/^(?:[·—–-]+|[,;:])\s+/u, '');
	if (end < text.length) slice = slice.replace(/(?:\s+[·—–-]+|[,;:])$/u, '');

	return `${start > 0 ? '…' : ''}${slice}${end < text.length ? '…' : ''}`;
}

/** Розбиває рядок на шматки для підсвічування збігів запиту без `@html`. */
export function highlightMatchParts(text: string, query: string): HighlightPart[] {
	if (!text) return [];
	const q = foldLetters(normalize(query));
	if (q.length < MIN_QUERY_LENGTH) return [{ text, match: false }];

	const folded = foldLetters(text);
	const compact = stripHyphens(folded);
	const compactQ = stripHyphens(q);
	const hasPhrase = folded.includes(q) || (compactQ.length >= MIN_QUERY_LENGTH && compact.includes(compactQ));
	const needles = hasPhrase ? [q] : words(q).filter((w) => w.length >= MIN_QUERY_LENGTH);
	if (needles.length === 0) return [{ text, match: false }];

	const ranges: [number, number][] = [];
	for (const needle of needles) {
		let from = 0;
		let foundDirect = false;
		while (from <= folded.length - needle.length) {
			const idx = folded.indexOf(needle, from);
			if (idx < 0) break;
			foundDirect = true;
			ranges.push([idx, idx + needle.length]);
			from = idx + needle.length;
		}
		if (!foundDirect) {
			const plain = stripHyphens(needle);
			if (plain.length >= MIN_QUERY_LENGTH && compact.includes(plain)) {
				for (const m of folded.matchAll(flexiblePattern(plain))) {
					if (m.index !== undefined) ranges.push([m.index, m.index + m[0].length]);
				}
			}
		}
	}
	if (ranges.length === 0) return [{ text, match: false }];

	ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	const merged: [number, number][] = [];
	for (const [start, end] of ranges) {
		const prev = merged[merged.length - 1];
		if (prev && start <= prev[1]) prev[1] = Math.max(prev[1], end);
		else merged.push([start, end]);
	}

	const parts: HighlightPart[] = [];
	let cursor = 0;
	for (const [start, end] of merged) {
		if (start > cursor) parts.push({ text: text.slice(cursor, start), match: false });
		parts.push({ text: text.slice(start, end), match: true });
		cursor = end;
	}
	if (cursor < text.length) parts.push({ text: text.slice(cursor), match: false });
	return parts;
}
