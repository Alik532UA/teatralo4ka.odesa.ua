/**
 * Базові типи ядра розрахунків рейтингової системи ОТШ.
 *
 * Чистий TypeScript без імпортів Svelte, Firebase, $app або DOM.
 * Джерело правил: docs/rating-system/02-domain-and-calculation.md.
 */

export type GroupKind = 'E' | 'T';
export type Department = 'E' | 'T' | 'MT' | 'M' | 'ART';
export type LessonsPerWeek = 1 | 2 | 3;
export type Semester = 1 | 2;

export type SubjectKind = 'group' | 'slotIndSpeech' | 'slotElective';
export type SlotType = 'indSpeech' | 'elective';
export type SlotState = 'active' | 'pending' | 'rejected';

export type FieldKey = 'att' | 'beh' | 'ctl' | 'work';
export type Src = 'missed' | 'percent' | 'grade';

export type FieldValue =
	| { kind: 'empty' }
	| { kind: 'num'; src: Src; missed?: number; percent?: number; grade?: number };

export interface FieldComputed {
	grade: number | null;
	percent?: number;
	percentRange?: readonly [number, number];
	missed?: number;
	missedRange?: readonly [number, number];
	missedApprox?: boolean;
}

export interface PercentGradeRow {
	readonly from: number;
	readonly to: number;
	readonly grade: number;
}

export interface AttendanceRow {
	readonly missed: number;
	readonly percent: number;
	readonly grade: number;
}

export interface ConversionTables {
	readonly version: string;
	readonly percentGrade: readonly PercentGradeRow[];
	readonly attendance: Readonly<Record<LessonsPerWeek, readonly AttendanceRow[]>>;
}

export interface SemesterFieldsInput {
	readonly na: boolean;
	readonly att?: FieldValue;
	readonly beh?: FieldValue;
	readonly ctl?: FieldValue;
	readonly work?: FieldValue;
}

export type ResultState = 'num' | 'NA' | 'INCOMPLETE';
export type NaReason = 'flag' | 'below' | 'dash';

export interface SemesterResult {
	readonly state: ResultState;
	readonly value?: number;
	readonly reason?: NaReason;
	readonly inputsCount: number;
	/** Ціле до перевірки порогу NA (якщо всі обов'язкові поля заповнені). */
	readonly rawGrade?: number;
	/** Чисельник зваженої суми: 99*a + 100*c + 101*w. */
	readonly weightedSum?: number;
	/** Кількість компонентів у формулі (2, 3 або 4 для acting у 2 сем. E). */
	readonly componentCount?: number;
}

export interface YearResult {
	readonly state: ResultState;
	readonly value?: number;
	readonly reason?: NaReason;
}

export interface GroupSubjectConfig {
	readonly key: string;
	readonly lessonsPerWeek: LessonsPerWeek;
	readonly order: number;
}

export interface StudentCellSummary {
	readonly subjectKey: string;
	readonly kind: 'subject' | 'slot';
	readonly slotState?: SlotState;
	readonly result: SemesterResult;
}

export interface ReadinessInput {
	readonly requiredSubjectKeys: readonly string[];
	readonly cells: readonly StudentCellSummary[];
	readonly openConflictCount: number;
	readonly slotsConfirmedNone?: boolean;
}

export interface ReadinessResult {
	readonly ready: boolean;
	readonly filledRequired: number;
	readonly totalRequired: number;
	readonly filledActiveSlots: number;
	readonly totalActiveSlots: number;
	readonly missingSubjectKeys: readonly string[];
	readonly hasOpenConflict: boolean;
	readonly slotsConfirmedNone: boolean;
}
