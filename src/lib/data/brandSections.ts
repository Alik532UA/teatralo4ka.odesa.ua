/**
 * Єдиний перелік розділів брендбуку: з нього малюються і ліва панель
 * (`BrandToc`), і перший блок із плитками (`BrandOverview`). Другий перелік
 * поруч розійшовся б із цим мовчки.
 *
 * `id` — якір на сторінці; `brandSections.test.ts` вимагає, щоб кожен існував.
 */
import {
	AVATAR_ASSETS,
	BIG_EMBLEM_VARIANTS,
	EMBLEM_VARIANTS,
	MINI_ICONS,
	PRO_TEATR_ASSETS,
	SEPARATE_ELEMENTS,
	UART_THEATRE_ASSETS
} from './brandAssets';
import { BRAND_AI_REMAKES } from './brandAiRemakes';
import { BRAND_COLORS, BRAND_FONT_WEIGHTS } from './brandStyle';

export type BrandSectionId =
	| 'crest'
	| 'crest-in-hands'
	| 'elements'
	| 'avatars'
	| 'uart-theatre'
	| 'pro-teatr'
	| 'colors'
	| 'typography'
	| 'particles'
	| 'ai-styles';

export type BrandGroupId = 'identity' | 'style';

export interface BrandSection {
	id: BrandSectionId;
	group: BrandGroupId;
	nameUk: string;
	nameEn: string;
	count: number;
	/** Форми для 1, 2–4 і 5+. */
	unitUk: [string, string, string];
	/** Однина й множина. */
	unitEn: [string, string];
}

export const BRAND_OVERVIEW = {
	id: 'sections-overview',
	nameUk: 'Розділи брендбуку',
	nameEn: 'BrandBook Sections'
} as const;

export const BRAND_RULES_ANCHOR = 'rules';

export const BRAND_GROUPS: { id: BrandGroupId; nameUk: string; nameEn: string }[] = [
	{ id: 'identity', nameUk: 'Айдентика та герби', nameEn: 'Identity & Crests' },
	{ id: 'style', nameUk: 'Стиль і графіка', nameEn: 'Style & Graphics' }
];

export const BRAND_SECTIONS: BrandSection[] = [
	{
		id: 'crest',
		group: 'identity',
		nameUk: 'Герб',
		nameEn: 'Crest',
		count: EMBLEM_VARIANTS.length,
		unitUk: ['варіант', 'варіанти', 'варіантів'],
		unitEn: ['variant', 'variants']
	},
	{
		id: 'crest-in-hands',
		group: 'identity',
		nameUk: 'Герб у долоньках',
		nameEn: 'Crest in Hands',
		count: BIG_EMBLEM_VARIANTS.length,
		unitUk: ['версія', 'версії', 'версій'],
		unitEn: ['version', 'versions']
	},
	{
		id: 'elements',
		group: 'identity',
		nameUk: 'Окремі елементи',
		nameEn: 'Isolated Elements',
		count: SEPARATE_ELEMENTS.length,
		unitUk: ['елемент', 'елементи', 'елементів'],
		unitEn: ['element', 'elements']
	},
	{
		id: 'avatars',
		group: 'identity',
		nameUk: 'Аватарки',
		nameEn: 'Avatars',
		count: AVATAR_ASSETS.length,
		unitUk: ['формат', 'формати', 'форматів'],
		unitEn: ['format', 'formats']
	},
	{
		id: 'uart-theatre',
		group: 'identity',
		nameUk: 'Театр «UArt»',
		nameEn: 'Theatre "UArt"',
		count: UART_THEATRE_ASSETS.length,
		unitUk: ['логотип', 'логотипи', 'логотипів'],
		unitEn: ['logo', 'logos']
	},
	{
		id: 'pro-teatr',
		group: 'identity',
		nameUk: 'ГО «PRO.ТЕАТР»',
		nameEn: 'NGO "PRO.THEATRE"',
		count: PRO_TEATR_ASSETS.length,
		unitUk: ['логотип', 'логотипи', 'логотипів'],
		unitEn: ['logo', 'logos']
	},
	{
		id: 'colors',
		group: 'style',
		nameUk: 'Фірмові кольори',
		nameEn: 'Brand Colors',
		count: BRAND_COLORS.length,
		unitUk: ['колір', 'кольори', 'кольорів'],
		unitEn: ['color', 'colors']
	},
	{
		id: 'typography',
		group: 'style',
		nameUk: 'Шрифт e-Ukraine',
		nameEn: 'e-Ukraine Font',
		count: BRAND_FONT_WEIGHTS.length,
		unitUk: ['накреслення', 'накреслення', 'накреслень'],
		unitEn: ['weight', 'weights']
	},
	{
		id: 'particles',
		group: 'style',
		nameUk: 'Мікро-частки',
		nameEn: 'Mini-Icons',
		count: MINI_ICONS.length,
		unitUk: ['значок', 'значки', 'значків'],
		unitEn: ['icon', 'icons']
	},
	{
		id: 'ai-styles',
		group: 'style',
		nameUk: 'AI-стилізації',
		nameEn: 'AI Stylizations',
		count: BRAND_AI_REMAKES.length,
		unitUk: ['стиль', 'стилі', 'стилів'],
		unitEn: ['style', 'styles']
	}
];

export function brandCountLabel(section: BrandSection, isEn: boolean): string {
	const rule = new Intl.PluralRules(isEn ? 'en' : 'uk').select(section.count);
	if (isEn) return `${section.count} ${section.unitEn[rule === 'one' ? 0 : 1]}`;
	const form = rule === 'one' ? 0 : rule === 'few' ? 1 : 2;
	return `${section.count} ${section.unitUk[form]}`;
}
