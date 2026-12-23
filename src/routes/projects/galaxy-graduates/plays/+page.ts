import { castIdsOf, loadPlayCast } from '#lib/data/playCast';
import { PLAYS, type Play } from '#lib/data/plays';

/**
 * Перелік показів дістає склад ЗВІДСИ, а не імпортом.
 *
 * Зріз складу переїхав із бандла в `static/galaxy/play-cast.json` — розбір і
 * замір у докблоці `data/playCast.ts`; коротко: 7 КБ, які їхали до кожного
 * відвідувача сайту заради двох сторінок галактики. `load` бере його `fetch`ем,
 * тож на пререндері він лягає в готовий HTML, а мережею не їде взагалі.
 *
 * Сторінці досить КЛЮЧІВ людей: вона малює ряд облич і показує, скільки людей
 * назвали виставу своєю. Ролі й уривки потрібні лише на сторінці самого показу,
 * і туди вони й приходять — повним зрізом.
 */
export async function load({ fetch, data }) {
	/* Картка з бандла плюс подробиці зі збірки (`+page.server.ts`). */
	const plays: Play[] = PLAYS.map((play) => ({ ...play, ...data.details[play.id] }));
	return { plays, castIds: castIdsOf(await loadPlayCast(fetch)) };
}
