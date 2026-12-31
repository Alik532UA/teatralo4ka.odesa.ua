import {
	CONVERSION_TABLES_V1,
	computeResult,
	computeYear,
	type ConversionTables,
	type FieldKey,
	type FieldValue,
	type GroupKind,
	type LessonsPerWeek,
	type Semester,
	type SemesterFieldsInput,
	type SemesterResult,
	type SubjectKind
} from '#lib/ratings/core';

export interface StoredField {
	src: 'missed' | 'percent' | 'grade';
	missed?: number;
	percent?: number;
	grade?: number;
	t: number;
}

export interface StoredSemesterCell {
	na: boolean;
	naUpdatedAt?: number;
	att?: StoredField;
	beh?: StoredField;
	ctl?: StoredField;
	work?: StoredField;
	result: SemesterResult;
}

export function storedToFieldValue(field: StoredField | undefined): FieldValue | undefined {
	if (!field) return undefined;
	const base: { kind: 'num'; src: StoredField['src']; missed?: number; percent?: number; grade?: number } = {
		kind: 'num',
		src: field.src
	};
	if (field.missed !== undefined) base.missed = field.missed;
	if (field.percent !== undefined) base.percent = field.percent;
	if (field.grade !== undefined) base.grade = field.grade;
	return base;
}

export function storedToFieldsInput(semCell: StoredSemesterCell | null | undefined): SemesterFieldsInput {
	if (!semCell) return { na: false };
	return {
		na: Boolean(semCell.na),
		att: storedToFieldValue(semCell.att),
		beh: storedToFieldValue(semCell.beh),
		ctl: storedToFieldValue(semCell.ctl),
		work: storedToFieldValue(semCell.work)
	};
}

export function subjectKindFromCell(cell: FirebaseFirestore.DocumentData): SubjectKind {
	if (cell.kind === 'slot') {
		return cell.slot === 'indSpeech' ? 'slotIndSpeech' : 'slotElective';
	}
	return 'group';
}

export function recomputeSemesterCell(
	semCell: StoredSemesterCell | null | undefined,
	params: {
		groupKind: GroupKind;
		subjectKind: SubjectKind;
		subjectKey: string;
		semester: Semester;
		lessonsPerWeek: LessonsPerWeek;
		naThreshold: number;
		tables?: ConversionTables;
	}
): StoredSemesterCell {
	const current: StoredSemesterCell = semCell
		? { ...semCell }
		: { na: false, result: { state: 'INCOMPLETE', inputsCount: 0 } };
	const input = storedToFieldsInput(current);
	const result = computeResult(input, {
		...params,
		tables: params.tables ?? CONVERSION_TABLES_V1
	});
	// Firestore не любить undefined усередині об'єктів — чистимо явно.
	const cleanResult: Record<string, unknown> = { state: result.state, inputsCount: result.inputsCount };
	if (result.value !== undefined) cleanResult.value = result.value;
	if (result.reason !== undefined) cleanResult.reason = result.reason;
	if (result.rawGrade !== undefined) cleanResult.rawGrade = result.rawGrade;
	current.result = cleanResult as unknown as SemesterResult;
	return current;
}

export { sameSemesterResult } from './security.ts';

export function computeFinalYear(
	s1: StoredSemesterCell | null | undefined,
	s2: StoredSemesterCell | null | undefined
): { year: number | 'NA' | null } {
	const r = computeYear(s1?.result ?? null, s2?.result ?? null);
	if (r.state === 'num' && r.value !== undefined) return { year: r.value };
	if (r.state === 'NA') return { year: 'NA' };
	return { year: null };
}

export function stripFieldUndefined(field: FieldValue, t: number): StoredField | null {
	if (field.kind === 'empty') return null;
	const out: StoredField = { src: field.src, t };
	if (field.src === 'missed' && field.missed !== undefined) out.missed = field.missed;
	if (field.src === 'percent' && field.percent !== undefined) out.percent = field.percent;
	if (field.src === 'grade' && field.grade !== undefined) out.grade = field.grade;
	return out;
}

export function isValidFieldForInput(field: FieldKey, value: FieldValue): boolean {
	if (value.kind === 'empty') return true;
	const validGrade = (g: number | undefined) => g !== undefined && Number.isInteger(g) && g >= 0 && g <= 12;
	const validPct = (p: number | undefined) => p !== undefined && Number.isInteger(p) && p >= 0 && p <= 100;
	if (field === 'beh') return value.src === 'grade' && validGrade(value.grade);
	if (field === 'att') {
		if (value.src === 'missed') {
			return value.missed !== undefined && Number.isInteger(value.missed) && value.missed >= 0 && value.missed <= 200;
		}
		if (value.src === 'percent') return validPct(value.percent);
		return validGrade(value.grade);
	}
	if (value.src === 'percent') return validPct(value.percent);
	if (value.src === 'grade') return validGrade(value.grade);
	return false;
}
