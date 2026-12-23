import { FULL_PLAYS } from '#lib/data/plays.server';

/**
 * Подробиці, яких немає в картці вистави: нагороди й записи для рядків,
 * учасники й заклад для пошуку (`matchesPlayQuery`).
 *
 * Лише ці чотири поля, а не повний реєстр: картки сторінка вже має з бандла, і
 * повтор подвоїв би вагу її HTML. Чому не в бандлі — `data/playCardKeys.ts`.
 */
export function load() {
	return {
		details: Object.fromEntries(
			FULL_PLAYS.map(({ id, awards, participants, institution, videoParts }) => [
				id,
				{ awards, participants, institution, videoParts }
			])
		)
	};
}
