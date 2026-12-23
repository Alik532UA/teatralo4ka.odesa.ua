/**
 * Легкий зріз реєстру вистав — єдине, що з нього їде в клієнтський бандл.
 *
 * ## Що було заміряно
 *
 * 23 грудня 2026 дані бандла стояли на 89 КБ brotli при стелі 90, і
 * найбільшим реєстром був `plays.data.json` — близько 34 КБ. Він приїжджав
 * цілком, хоч склад із паперу, дати, примітки, нагороди й записи вечорів
 * читають лише три сторінки.
 *
 * ## Що робить цей скрипт
 *
 * Читає `src/lib/data/plays.data.json` — ДЖЕРЕЛО, яке редагують руками, — і
 * пише `src/lib/data/plays.core.json` із самими полями `PLAY_CARD_KEYS`.
 * Подробиці нікуди не копіюються: сторінки, яким вони потрібні, читають
 * повний реєстр на збірці (`data/plays.server.ts`).
 *
 * ## Чому згенерований файл лежить у репозиторії
 *
 * Так само, як `news-cards.data.json`: щоб `npm run dev` і перевірки працювали
 * без попереднього прогону збірки. Розходження з джерелом стереже гейт
 * `src/lib/data/play-core.test.ts`; `npm run build` перегенеровує сам.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { PLAY_CARD_KEYS } from '../src/lib/data/playCardKeys';

const ДЖЕРЕЛО = 'src/lib/data/plays.data.json';
export const ЦІЛЬ = 'src/lib/data/plays.core.json';

/** Вміст зрізу. Запис на рядок — щоб у діффі було видно, котра вистава змінилася. */
export function зібрати(): string {
	const вистави = JSON.parse(readFileSync(ДЖЕРЕЛО, 'utf8')) as Record<string, unknown>[];
	const рядки = вистави.map((вистава) =>
		JSON.stringify(
			Object.fromEntries(
				PLAY_CARD_KEYS.filter((key) => вистава[key] !== undefined).map((key) => [key, вистава[key]])
			)
		)
	);
	return `[\n${рядки.join(',\n')}\n]\n`;
}

if (process.argv[1]?.includes('build-play-core')) {
	writeFileSync(ЦІЛЬ, зібрати(), 'utf8');
	console.log(`🎭 зріз вистав для бандла → ${ЦІЛЬ}`);
}
