import type { ReadinessInput, ReadinessResult } from './types.ts';

/**
 * Перевірка готовності учня до табеля («Усе заповнено», US-30…US-33, US-56).
 *
 * Учень готовий, коли:
 * 1. усі обов'язкові предмети мають підсумкову `num` або `NA`;
 * 2. усі активні слоти (`slotState === 'active'`) мають підсумкову `num` або `NA`;
 * 3. немає відкритої суперечності за слотами учня.
 */
export function computeStudentReadiness(input: ReadinessInput): ReadinessResult {
	const cellBySubject = new Map(
		input.cells.filter((c) => c.kind === 'subject').map((c) => [c.subjectKey, c])
	);

	const missingSubjectKeys: string[] = [];
	let filledRequired = 0;
	for (const key of input.requiredSubjectKeys) {
		const cell = cellBySubject.get(key);
		if (cell && (cell.result.state === 'num' || cell.result.state === 'NA')) {
			filledRequired += 1;
		} else {
			missingSubjectKeys.push(key);
		}
	}

	const activeSlots = input.cells.filter(
		(c) => c.kind === 'slot' && c.slotState === 'active'
	);
	let filledActiveSlots = 0;
	for (const slot of activeSlots) {
		if (slot.result.state === 'num' || slot.result.state === 'NA') {
			filledActiveSlots += 1;
		} else {
			missingSubjectKeys.push(slot.subjectKey);
		}
	}

	const hasOpenConflict = input.openConflictCount > 0;
	const ready =
		filledRequired === input.requiredSubjectKeys.length &&
		filledActiveSlots === activeSlots.length &&
		!hasOpenConflict;

	return {
		ready,
		filledRequired,
		totalRequired: input.requiredSubjectKeys.length,
		filledActiveSlots,
		totalActiveSlots: activeSlots.length,
		missingSubjectKeys,
		hasOpenConflict,
		slotsConfirmedNone: Boolean(input.slotsConfirmedNone)
	};
}
