import { percentToGradeAtt } from './attendance.ts';
import { columnsFor } from './columns.ts';
import { percentToGrade } from './convert.ts';
import { CONVERSION_TABLES_V1, DEFAULT_NA_THRESHOLD } from './tables.ts';
import { missedToPercent } from './attendance.ts';
import type {
	ConversionTables,
	FieldKey,
	FieldValue,
	GroupKind,
	LessonsPerWeek,
	Semester,
	SemesterFieldsInput,
	SemesterResult,
	SubjectKind,
	YearResult
} from './types.ts';

/**
 * Оцінка (0..12) із `FieldValue`, або `null` якщо поле порожнє.
 */
export function resolveFieldGrade(
	field: FieldKey,
	value: FieldValue | undefined,
	lpw: LessonsPerWeek,
	tables: ConversionTables = CONVERSION_TABLES_V1
): number | null {
	if (!value || value.kind === 'empty') return null;
	if (field === 'beh') {
		return value.src === 'grade' && typeof value.grade === 'number' ? value.grade : null;
	}
	if (value.src === 'grade' && typeof value.grade === 'number') {
		return value.grade;
	}
	if (value.src === 'percent' && typeof value.percent === 'number') {
		return field === 'att'
			? percentToGradeAtt(value.percent, lpw, tables)
			: percentToGrade(value.percent, tables);
	}
	if (field === 'att' && value.src === 'missed' && typeof value.missed === 'number') {
		const pct = missedToPercent(value.missed, lpw, tables);
		return percentToGradeAtt(pct, lpw, tables);
	}
	return null;
}

/**
 * Округлення половини вгору (half away from zero) цілими числами (A-04):
 * floor((2 * sum + denom) / (2 * denom)) для sum ≥ 0, denom > 0.
 */
export function roundHalfUpDiv(sum: number, denom: number): number {
	return Math.floor((2 * sum + denom) / (2 * denom));
}

export interface ComputeResultOptions {
	readonly groupKind: GroupKind;
	readonly subjectKind: SubjectKind;
	readonly subjectKey: string;
	readonly semester: Semester;
	readonly lessonsPerWeek: LessonsPerWeek;
	readonly naThreshold?: number;
	readonly tables?: ConversionTables;
}

/**
 * Обчислення підсумкової оцінки за семестр (02 §5–6).
 *
 * Формула в цілих числах:
 *   sum = 99*a + 100*(опційні beh/ctl) + 101*w
 *   n   = 2 + кількість заповнених опційних полів
 *   bal = floor((2 * sum + 100 * n) / (200 * n))
 */
export function computeResult(
	input: SemesterFieldsInput,
	opts: ComputeResultOptions
): SemesterResult {
	const tables = opts.tables ?? CONVERSION_TABLES_V1;
	const naThreshold = opts.naThreshold ?? DEFAULT_NA_THRESHOLD;
	const allowed = columnsFor({
		groupKind: opts.groupKind,
		subjectKind: opts.subjectKind,
		subjectKey: opts.subjectKey,
		semester: opts.semester
	});

	if (input.na) {
		return { state: 'NA', reason: 'flag', inputsCount: 0 };
	}

	const a = resolveFieldGrade('att', input.att, opts.lessonsPerWeek, tables);
	const w = resolveFieldGrade('work', input.work, opts.lessonsPerWeek, tables);
	const b = allowed.includes('beh')
		? resolveFieldGrade('beh', input.beh, opts.lessonsPerWeek, tables)
		: null;
	const c = allowed.includes('ctl')
		? resolveFieldGrade('ctl', input.ctl, opts.lessonsPerWeek, tables)
		: null;

	const optionals: number[] = [];
	if (b !== null) optionals.push(b);
	if (c !== null) optionals.push(c);

	const inputsCount = (a !== null ? 1 : 0) + (w !== null ? 1 : 0) + optionals.length;

	if (a === null || w === null) {
		return { state: 'INCOMPLETE', inputsCount };
	}

	const n = 2 + optionals.length;
	const optSum = optionals.reduce((acc, g) => acc + 100 * g, 0);
	const sum = 99 * a + optSum + 101 * w;
	const rawGrade = roundHalfUpDiv(sum, 100 * n);

	if (rawGrade < naThreshold) {
		return { state: 'NA', reason: 'below', inputsCount, rawGrade, weightedSum: sum, componentCount: n };
	}
	return { state: 'num', value: rawGrade, inputsCount, rawGrade, weightedSum: sum, componentCount: n };
}

/**
 * Підсумкова за рік (02 §7):
 * - обидва NA → NA
 * - обидва числа → floor((s1 + s2 + 1) / 2)
 * - одне число, інше NA → те число (OQ-04)
 * - є INCOMPLETE → INCOMPLETE
 */
export function computeYear(s1: SemesterResult | null, s2: SemesterResult | null): YearResult {
	if (!s1 || !s2 || s1.state === 'INCOMPLETE' || s2.state === 'INCOMPLETE') {
		return { state: 'INCOMPLETE' };
	}
	if (s1.state === 'NA' && s2.state === 'NA') {
		return { state: 'NA', reason: 'flag' };
	}
	if (s1.state === 'num' && s2.state === 'NA') {
		return { state: 'num', value: s1.value };
	}
	if (s1.state === 'NA' && s2.state === 'num') {
		return { state: 'num', value: s2.value };
	}
	const v1 = s1.value ?? 0;
	const v2 = s2.value ?? 0;
	return { state: 'num', value: Math.floor((v1 + v2 + 1) / 2) };
}

/** Текстове пояснення формули для UI картки учня (01 §2.7). */
export function explainResult(
	input: SemesterFieldsInput,
	opts: ComputeResultOptions,
	result: SemesterResult
): string {
	if (result.state === 'NA' && result.reason === 'flag') {
		return 'Позначено вручну: Не атестовано';
	}
	if (result.state === 'INCOMPLETE') {
		return 'Заповніть обовʼязкові поля: Відвідування та Робота на уроці.';
	}
	const tables = opts.tables ?? CONVERSION_TABLES_V1;
	const allowed = columnsFor(opts);
	const a = resolveFieldGrade('att', input.att, opts.lessonsPerWeek, tables);
	const w = resolveFieldGrade('work', input.work, opts.lessonsPerWeek, tables);
	const b = allowed.includes('beh') ? resolveFieldGrade('beh', input.beh, opts.lessonsPerWeek, tables) : null;
	const c = allowed.includes('ctl') ? resolveFieldGrade('ctl', input.ctl, opts.lessonsPerWeek, tables) : null;

	const parts: string[] = [];
	if (a !== null) parts.push(`відвідування ${a}×0,99`);
	if (b !== null) parts.push(`поведінка ${b}`);
	if (c !== null) parts.push(`контрольний ${c}`);
	if (w !== null) parts.push(`робота ${w}×1,01`);

	const n = result.componentCount ?? parts.length;
	const exact = result.weightedSum !== undefined ? (result.weightedSum / (100 * n)).toFixed(2).replace('.', ',') : '';
	const threshold = opts.naThreshold ?? DEFAULT_NA_THRESHOLD;
	const tail =
		result.state === 'NA' && result.reason === 'below'
			? `NA (рахунок ${result.rawGrade} < порогу ${threshold})`
			: `${result.value}`;
	return `(${parts.join(' + ')}) ÷ ${n} = ${exact} → ${tail}`;
}
