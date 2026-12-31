import type { FieldKey, GroupKind, Semester, SubjectKind } from './types.ts';

export interface ColumnsInput {
	readonly groupKind: GroupKind;
	readonly subjectKind: SubjectKind;
	readonly subjectKey: string;
	readonly semester: Semester;
}

/**
 * Перелік допустимих полів предмета у семестрі (02 §1.1).
 *
 * Винятки (підтверджено директором 2026-12-14):
 * - У групах `E` слоти `indSpeech` і `elective` мають `ctl` замість `beh`.
 * - У групах `E` у 2-му семестрі `acting` має і `beh`, і `ctl`.
 * - У групах `T` колонка `ctl` — у всіх предметах.
 */
export function columnsFor(input: ColumnsInput): readonly FieldKey[] {
	const { groupKind, subjectKind, subjectKey, semester } = input;
	if (groupKind === 'T') {
		return ['att', 'ctl', 'work'];
	}
	if (subjectKind === 'slotIndSpeech' || subjectKind === 'slotElective') {
		return ['att', 'ctl', 'work'];
	}
	if (subjectKey === 'acting' && semester === 2) {
		return ['att', 'beh', 'ctl', 'work'];
	}
	return ['att', 'beh', 'work'];
}

/** Обов'язкові поля предмета (02 §5). `beh` і `ctl` необов'язкові (A-14, OQ-03). */
export const REQUIRED_FIELDS: readonly FieldKey[] = ['att', 'work'];

export function isFieldAllowed(field: FieldKey, input: ColumnsInput): boolean {
	return columnsFor(input).includes(field);
}
