import { getMasterBySlug, masterProfileJson, type MasterProfile } from '#lib/data/masters';
import { fullPlaysByIds } from '#lib/data/plays.server';
import type { PageServerLoad } from './$types';

/**
 * Вистави майстра з усіма полями: перелік фільтрує їх за нагородами й записом і
 * шукає за учасниками, а цього в картці вистави немає (`data/playCardKeys.ts`).
 *
 * Ключі вистав беруться так само, як `+page.ts` зливає анкету майстра: профіль
 * переважає запис реєстру. Без профілю лишається реєстр.
 */
export const load: PageServerLoad = async ({ params, fetch }) => {
	const master = getMasterBySlug(params.slug);
	if (!master) return { plays: [] };

	const response = await fetch(masterProfileJson(master.slug));
	const profile = response.ok ? ((await response.json()) as Partial<MasterProfile>) : null;

	return { plays: fullPlaysByIds(profile?.playIds ?? master.playIds ?? []) };
};
