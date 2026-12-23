import playsData from './plays.data.json';
import { pickPlays, type Play } from './plays';

/**
 * ПОВНИЙ реєстр вистав — лише на збірці.
 *
 * Суфікс `.server` не прикраса: SvelteKit відмовляється збирати, якщо такий
 * модуль імпортує клієнтський код. Саме це й треба — один звичайний імпорт із
 * компонента повернув би всі ≈34 КБ brotli кожному відвідувачеві.
 *
 * Читають його `+page.server.ts` трьох сторінок і перевірки. Сторінки
 * пререндеряться, тож «сервер» тут — це машина збірки: кожна сторінка дістає
 * у свій HTML лише свої вистави.
 */
export const FULL_PLAYS: readonly Play[] = playsData satisfies readonly Play[];

const BY_ID = new Map(FULL_PLAYS.map((p) => [p.id, p]));

export function getFullPlayById(id: string): Play | undefined {
	return BY_ID.get(id);
}

/** Те саме, що `playsByIds`, але з усіма полями. */
export function fullPlaysByIds(ids: readonly string[]): Play[] {
	return pickPlays(BY_ID, ids);
}
