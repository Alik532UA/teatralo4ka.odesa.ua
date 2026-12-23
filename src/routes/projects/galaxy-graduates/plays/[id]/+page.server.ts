import { getFullPlayById } from '#lib/data/plays.server';

/**
 * Вистава з усіма полями — лише своя, і лише на свою сторінку.
 *
 * `null`, а не 404 тут: для перейменованої адреси запису теж немає, а
 * перенаправляє її `+page.ts`, і помилка звідси випередила б його.
 */
export function load({ params }) {
	return { play: getFullPlayById(params.id) ?? null };
}
