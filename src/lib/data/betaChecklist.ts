import { RENAMED_NEWS_IDS } from '#lib/config/newsAliases';
import { RENAMED_PATHS } from '#lib/config/renamedAddresses';
import { CODE_NEWS } from '#lib/config/codeNews';
import { COMMON_CHECKS } from './betaChecks/common';
import { CONTENT_CHECKS, PAGES_CHECKS } from './betaChecks/pagesContent';
import { PROJECTS_CHECKS } from './betaChecks/projects';
import { GALAXY_CHECKS } from './betaChecks/galaxy';
import { ADMIN_CHECKS, CALENDAR_CHECKS } from './betaChecks/adminCalendar';

export interface Localized {
	uk: string;
	en: string;
}

export interface LocalizedSteps {
	uk: readonly string[];
	en: readonly string[];
}

export type Coverage = 'manual' | 'testable' | 'covered';
export const COVERAGE_ORDER: readonly Coverage[] = ['manual', 'testable', 'covered'];

export interface BetaCheck {
	id: string;
	category: Localized;
	text: Localized;
	steps?: LocalizedSteps;
	coverage: Coverage;
	test?: string;
	testid?: string;
	negative?: true;
}

export interface BetaTab {
	id: string;
	title: Localized;
	routes: readonly string[];
	checks: readonly BetaCheck[];
}

export const BETA_UNCOVERED_ROUTES: readonly string[] = [
	'/projects/galaxy-graduates/update',
	...Object.keys(RENAMED_NEWS_IDS).map((id) => `/news/${id}`),
	...RENAMED_PATHS.map(([oldPath]) => oldPath)
];

export const BETA_TABS: readonly BetaTab[] = [
	{
		id: 'common',
		title: { uk: 'Спільне для сайту', en: 'Site-wide' },
		routes: ['/'],
		checks: COMMON_CHECKS
	},
	{
		id: 'pages',
		title: { uk: 'Сторінки з текстом', en: 'Text pages' },
		routes: [
			'/about',
			'/history',
			'/contacts',
			'/admission',
			'/documents',
			'/documents/statute',
			'/departments/theatre',
			'/departments/aesthetic',
			'/departments/music',
			'/departments/art',
			'/residents/adults',
			'/residents/kids',
			'/residents/graduates'
		],
		checks: PAGES_CHECKS
	},
	{
		id: 'content',
		title: { uk: 'Новини й проєкти з бази', en: 'News and projects from the database' },
		routes: ['/news', ...CODE_NEWS.map((news) => `/news/${news.id}`), '/projects'],
		checks: CONTENT_CHECKS
	},
	{
		id: 'projects',
		title: { uk: 'Проєкти й галактика випускників', en: 'Projects and the graduates galaxy' },
		routes: [
			'/projects/teatr-pro',
			'/projects/anniversary-digest',
			'/projects/festival',
			'/projects/galaxy-graduates',
			'/projects/galaxy-graduates/form',
			'/projects/creativity-planet',
			'/projects/creativity-planet/form',
			'/projects/photo-archive',
			'/projects/spring-odesa-theatre',
			'/projects/support-production',
			'/projects/stage-speech',
			'/projects/stage-speech/hexameter',
			'/projects/stage-speech/yarmarok',
			'/projects/stage-speech/diction-norm',
			'/projects/stage-speech/skoromovky',
			'/projects/stage-speech/cumulative-tales',
			'/projects/stage-speech/voice-power',
			'/projects/stage-speech/rhythm-trainer',
			'/projects/brandbook',
			'/projects/tkach-perekladach',
			'/projects/UArt',
			'/fest-odesa-teatr-pro',
			'/fest-odessa-teatr-pro',
			'/posters',
			'/anniversary-30'
		],
		checks: PROJECTS_CHECKS
	},
	{
		id: 'galaxy',
		title: { uk: 'Розділи галактики', en: 'Galaxy sections' },
		routes: [
			'/projects/galaxy-graduates/plays',
			'/projects/galaxy-graduates/groups',
			'/projects/galaxy-graduates/festivals',
			'/projects/galaxy-graduates/institutions',
			'/projects/galaxy-graduates/theatres',
			'/projects/galaxy-graduates/masters',
			'/projects/galaxy-graduates/friends'
		],
		checks: GALAXY_CHECKS
	},
	{
		id: 'admin',
		title: { uk: 'Адмінка', en: 'Admin panel' },
		routes: [
			'/admin',
			'/admin/login',
			'/admin/articles',
			'/admin/articles/new',
			'/admin/content',
			'/admin/content/new',
			'/admin/pages',
			'/admin/pages/new',
			'/admin/settings',
			'/admin/submissions',
			'/admin/contacts',
			'/admin/users'
		],
		checks: ADMIN_CHECKS
	},
	{
		id: 'calendar',
		title: { uk: 'Навчальний календар', en: 'Academic calendar' },
		routes: ['/calendar'],
		checks: CALENDAR_CHECKS
	}
];

export const BETA_CHECKS: readonly BetaCheck[] = BETA_TABS.flatMap((tab) => tab.checks);

export const UI_TEXT = {
	pageTitle: { uk: 'Чеклист бета-тестування', en: 'Beta testing checklist' },
	backHome: { uk: 'На головну', en: 'Home' },
	intro: {
		uk: 'Список того, чого не вміє перевірити машина. Позначки зберігаються лише у вашому браузері й нікуди не надсилаються. Наприкінці натисніть «Скопіювати звіт» і надішліть текст автору.',
		en: 'A list of what machines cannot check. Your marks stay in this browser only and are never sent anywhere. When done, press “Copy report” and send the text to the author.'
	},
	levels: {
		manual: {
			uk: 'Лише людина — машина цього не вміє',
			en: 'Human only — machines cannot do this'
		},
		testable: {
			uk: 'Автотест можливий, але його ще немає',
			en: 'Automatable, but no test yet'
		},
		covered: {
			uk: 'Покрито автотестом — тут помилка означає дефект ТЕСТА',
			en: 'Covered by a test — a failure here means the TEST is broken'
		}
	},
	levelHints: {
		manual: {
			uk: 'Починайте звідси: це перевіряє лише жива людина.',
			en: 'Start here: only a human observer can check these.'
		},
		testable: {
			uk: 'Ці перевірки варто додати в автотести.',
			en: 'These checks are good candidates for automated tests.'
		},
		covered: {
			uk: 'Помилка тут означає баг у тесті, що це перевіряє.',
			en: 'A failure here indicates a blind spot in the automated test.'
		}
	},
	votes: {
		fail: { uk: 'Не працює', en: 'Broken' },
		unclear: { uk: 'Не зрозуміло', en: 'Unclear' },
		ok: { uk: 'Працює', en: 'Works' },
		skip: { uk: 'Пропустити', en: 'Skip' }
	},
	progress: { uk: 'Позначено на цій версії', en: 'Marked on this version' },
	staleTotal: { uk: 'З інших версій: {n}', en: 'From other versions: {n}' },
	emptyTab: {
		uk: 'Тут поки нічого — перевірок у цьому розділі ще немає.',
		en: 'Nothing here yet — there are no checks in this section yet.'
	},
	stepsLabel: { uk: 'Кроки перевірки', en: 'Verification steps' },
	stale: { uk: 'позначено на іншій версії', en: 'marked on another version' },
	report: { uk: 'Скопіювати звіт', en: 'Copy report' },
	reportCopied: { uk: 'Звіт у буфері обміну', en: 'Report copied to clipboard' },
	reportFallback: {
		uk: 'Буфер обміну недоступний — скопіюйте текст із поля нижче',
		en: 'Clipboard unavailable — copy the text from the field below'
	},
	clear: { uk: 'Стерти всі позначки', en: 'Clear all marks' },
	clearConfirm: {
		uk: 'Стерти всі позначки цього чеклиста?',
		en: 'Clear every mark in this checklist?'
	},
	coveredBy: { uk: 'Покрито', en: 'Covered by' },
	screens: { uk: 'Де це дивитися:', en: 'Where to look:' }
} as const;
