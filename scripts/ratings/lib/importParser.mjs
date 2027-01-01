import { computeResult, DEFAULT_NA_THRESHOLD } from '../../../src/lib/ratings/core/index.ts';

/**
 * @typedef {{ kind: 'empty' }
 *   | { kind: 'dash' }
 *   | { kind: 'invalid'; raw: string }
 *   | { kind: 'num'; src: 'grade'; grade: number; rawNumber?: number; nonInteger?: boolean; outOfRange?: boolean }
 *   | { kind: 'num'; src: 'percent'; percent: number; rawNumber?: number; nonInteger?: boolean; outOfRange?: boolean }
 * } ParsedImportCell
 */

/**
 * @typedef {{
 *   code: string;
 *   kind?: string;
 *   roster?: Record<string, unknown>;
 *   subjects?: Array<{
 *     key: string;
 *     lessonsPerWeek?: number;
 *     isSlot?: boolean;
 *     students?: Record<string, {
 *       inputs?: Record<string, unknown>;
 *       finalShown?: unknown;
 *       finalIsConstant?: boolean;
 *     }>;
 *   }>;
 * }} ImportGroup
 */

/**
 * @typedef {{ groups?: ImportGroup[] }} ImportPayload
 */

/**
 * Розбір клітинки експорту без прихованого округлення (R3-03).
 * Дробові значення зберігають `rawNumber` і `nonInteger`, щоб звіт
 * явно показував кожну потенційну розбіжність замість мовчазного `Math.round`.
 *
 * @param {unknown} val
 * @param {boolean} [isBeh]
 * @returns {ParsedImportCell}
 */
export function parseInputCell(val, isBeh = false) {
	if (val === undefined || val === null || val === '') return { kind: 'empty' };
	const trimmed = String(val).trim();
	if (trimmed === '-' || trimmed === '—') return { kind: 'dash' };
	const num = Number(trimmed.replace('%', '').replace(',', '.').trim());
	if (!Number.isFinite(num)) return { kind: 'invalid', raw: trimmed };
	const isNonInt = !Number.isInteger(num);
	const clamped = isBeh ? Math.min(12, Math.max(0, Math.round(num))) : Math.min(100, Math.max(0, Math.round(num)));
	const outOfRange = isBeh ? num < 0 || num > 12 : num < 0 || num > 100;
	/** @type {ParsedImportCell} */
	const base = isBeh ? { kind: 'num', src: 'grade', grade: clamped } : { kind: 'num', src: 'percent', percent: clamped };
	if (isNonInt || outOfRange) {
		return {
			...base,
			rawNumber: num,
			...(isNonInt ? { nonInteger: true } : {}),
			...(outOfRange ? { outOfRange: true } : {})
		};
	}
	return base;
}

/**
 * @param {unknown} shown
 * @returns {string}
 */
export function normShown(shown) {
	if (shown === undefined || shown === null || shown === '') return 'INCOMPLETE';
	const s = String(shown).trim();
	if (s === 'ф' || s === 'Φ') return 'INCOMPLETE';
	if (/^na$/i.test(s) || /^н\/?а$/i.test(s)) return 'NA';
	const n = Number(s.replace(',', '.'));
	return Number.isFinite(n) ? String(n) : s;
}

/**
 * Підготовка імпорту 1-го семестру без запису в БД.
 * Використовує лише коди груп, ключі предметів і номери учнів (жодних ПІБ).
 *
 * @param {ImportPayload} raw
 * @param {{ yearId?: string }} [opts]
 */
export function planSem1Import(raw, { yearId = '2026-2027' } = {}) {
	const groups = Array.isArray(raw?.groups) ? raw.groups : [];
	let totalStudents = 0;
	let totalCells = 0;
	let dashSubjects = 0;
	let partialDash = 0;
	let constants = 0;
	/** @type {Array<{ group: string; subject: string; no: number; field: string; rawNumber: number | undefined; nonInteger: boolean; outOfRange: boolean }>} */
	const nonIntegerInputs = [];
	/** @type {Array<{
	 *   cellId: string;
	 *   groupId: string;
	 *   groupCode: string;
	 *   studentId: string;
	 *   no: number;
	 *   subjectKey: string;
	 *   lessonsPerWeek: 1 | 2 | 3;
	 *   na: boolean;
	 *   partialDash: boolean;
	 *   att: { kind: 'num'; src: 'percent'; percent: number } | undefined;
	 *   beh: { kind: 'num'; src: 'grade'; grade: number } | undefined;
	 *   ctl: { kind: 'num'; src: 'percent'; percent: number } | undefined;
	 *   work: { kind: 'num'; src: 'percent'; percent: number } | undefined;
	 *   result: ReturnType<typeof computeResult>;
	 *   finalShown: unknown;
	 *   finalIsConstant: boolean;
	 * }>} */
	const prepared = [];

	for (const g of groups) {
		const groupKind = g.kind === 'E' ? 'E' : 'T';
		const groupId = `${yearId}_${g.code}`;
		const subjects = Array.isArray(g.subjects) ? g.subjects : [];
		for (const s of subjects) {
			/** @type {1 | 2 | 3} */
			const lpw = s.lessonsPerWeek === 1 || s.lessonsPerWeek === 3 ? s.lessonsPerWeek : 2;
			const stuMap = s.students ?? {};
			for (const [noStr, rec] of Object.entries(stuMap)) {
				const no = Number(noStr);
				const inp = rec.inputs ?? {};
				const attRaw = parseInputCell(inp.att, false);
				const workRaw = parseInputCell(inp.work, false);
				const midKey = groupKind === 'E' && !s.isSlot ? 'beh' : 'ctl';
				const midRaw = parseInputCell(inp[midKey], midKey === 'beh');

				/** @type {Array<[string, ParsedImportCell]>} */
				const checked = [
					['att', attRaw],
					[midKey, midRaw],
					['work', workRaw]
				];
				for (const [field, parsed] of checked) {
					if (parsed.kind === 'num' && (parsed.nonInteger || parsed.outOfRange)) {
						nonIntegerInputs.push({
							group: g.code,
							subject: s.key,
							no,
							field,
							rawNumber: parsed.rawNumber,
							nonInteger: Boolean(parsed.nonInteger),
							outOfRange: Boolean(parsed.outOfRange)
						});
					}
				}

				const allDash =
					attRaw.kind === 'dash' &&
					workRaw.kind === 'dash' &&
					(midRaw.kind === 'dash' || midRaw.kind === 'empty');
				if (allDash) dashSubjects += 1;
				else if (attRaw.kind === 'dash' || workRaw.kind === 'dash') partialDash += 1;
				if (rec.finalIsConstant) constants += 1;

				/** @type {{ kind: 'num'; src: 'percent'; percent: number } | undefined} */
				const att = attRaw.kind === 'num' && attRaw.src === 'percent' ? { kind: 'num', src: 'percent', percent: attRaw.percent } : undefined;
				/** @type {{ kind: 'num'; src: 'percent'; percent: number } | undefined} */
				const work = workRaw.kind === 'num' && workRaw.src === 'percent' ? { kind: 'num', src: 'percent', percent: workRaw.percent } : undefined;
				/** @type {{ kind: 'num'; src: 'grade'; grade: number } | undefined} */
				const beh = midKey === 'beh' && midRaw.kind === 'num' && midRaw.src === 'grade' ? { kind: 'num', src: 'grade', grade: midRaw.grade } : undefined;
				/** @type {{ kind: 'num'; src: 'percent'; percent: number } | undefined} */
				const ctl = midKey === 'ctl' && midRaw.kind === 'num' && midRaw.src === 'percent' ? { kind: 'num', src: 'percent', percent: midRaw.percent } : undefined;

				const result = computeResult(
					{ na: allDash, att, beh, ctl, work },
					{
						groupKind,
						subjectKind: s.isSlot ? (s.key === 'indSpeech' ? 'slotIndSpeech' : 'slotElective') : 'group',
						subjectKey: s.key,
						semester: 1,
						lessonsPerWeek: lpw,
						naThreshold: DEFAULT_NA_THRESHOLD
					}
				);

				prepared.push({
					cellId: `${yearId}_${g.code}_no${no}_${s.key}`,
					groupId,
					groupCode: g.code,
					studentId: `${g.code}_no${no}`,
					no,
					subjectKey: s.key,
					lessonsPerWeek: lpw,
					na: allDash,
					partialDash: !allDash && (attRaw.kind === 'dash' || workRaw.kind === 'dash'),
					att,
					beh,
					ctl,
					work,
					result,
					finalShown: rec.finalShown,
					finalIsConstant: Boolean(rec.finalIsConstant)
				});
				totalCells += 1;
			}
		}
		totalStudents += Object.keys(g.roster ?? {}).length;
	}

	return {
		summary: {
			groups: groups.length,
			students: totalStudents,
			cells: totalCells,
			naAllDash: dashSubjects,
			partialDash,
			manualConstants: constants,
			nonIntegerCount: nonIntegerInputs.length
		},
		nonIntegerInputs,
		prepared
	};
}

/**
 * @param {ImportPayload} raw
 * @param {{ yearId?: string }} [opts]
 */
export function runGoldenCheck(raw, { yearId = '2026-2027' } = {}) {
	const { prepared, nonIntegerInputs } = planSem1Import(raw, { yearId });
	/** @type {Map<string, string[]>} */
	const nonIntByCell = new Map();
	for (const item of nonIntegerInputs) {
		const key = `${item.group}|${item.subject}|${item.no}`;
		const list = nonIntByCell.get(key) ?? [];
		list.push(`${item.field}=${item.rawNumber}`);
		nonIntByCell.set(key, list);
	}

	let matched = 0;
	let unexplained = 0;
	/** @type {Array<{ group: string; subject: string; no: number; calc: string; shown: string; reason: string }>} */
	const diffs = [];

	for (const item of prepared) {
		const calcStr = item.result.state === 'num' ? String(item.result.value) : item.result.state;
		const shownStr = normShown(item.finalShown);
		const nonIntList = nonIntByCell.get(`${item.groupCode}|${item.subjectKey}|${item.no}`);
		if (calcStr === shownStr && !nonIntList) {
			matched += 1;
			continue;
		}
		let reason = 'UNEXPLAINED';
		if (nonIntList) reason = `non-integer-or-range(${nonIntList.join(',')})`;
		else if (item.finalIsConstant) reason = 'manual-constant';
		else if (item.partialDash) reason = 'partial-dash';
		else unexplained += 1;

		diffs.push({
			group: item.groupCode,
			subject: item.subjectKey,
			no: item.no,
			calc: calcStr,
			shown: shownStr,
			reason
		});
	}

	const total = prepared.length;
	const pct = total > 0 ? ((matched / total) * 100).toFixed(2) : '0.00';
	const lines = [
		'# Золота звірка (golden-diffs)',
		'',
		`- Усього клітинок: **${total}**`,
		`- Повний збіг: **${matched}** (${pct}%)`,
		`- Розбіжностей: **${diffs.length}**`,
		`- Дробових/поза діапазоном: **${nonIntegerInputs.length}**`,
		`- Нез'ясованих: **${unexplained}**`,
		'',
		'| Група | Предмет | № | Система | Таблиця | Причина |',
		'|---|---|---|---|---|---|',
		...diffs.map((d) => `| ${d.group} | ${d.subject} | ${d.no} | ${d.calc} | ${d.shown} | ${d.reason} |`)
	];

	return { total, matched, unexplained, diffs, nonIntegerInputs, pct, markdown: lines.join('\n') + '\n' };
}
