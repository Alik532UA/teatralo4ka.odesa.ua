/**
 * Службова сторінка для викладачів: покроковий опитувальник «Оцінки й табелі».
 *
 * Адреса працює завжди, але поза індексом, мапою сайту й меню (`HIDDEN_ROUTES`):
 * посилання на неї дають руками. Весь вміст і стан живуть на клієнті, тож
 * завантажувач віддає лише назву й опис — рівно як службова сторінка статистики.
 */
import { localeFromPath } from '#lib/i18n/routing';

export const prerender = true;

export function load({ url }: { url: URL }) {
	const isEn = localeFromPath(url.pathname) === 'en';
	return {
		seoTitle: isEn ? 'Grades and report cards: step by step' : 'Оцінки й табелі: покроково',
		seoDescription: isEn
			? 'A step-by-step guide for teachers of Odesa Theatre School: how to get access, fill in the rating tables and report back.'
			: 'Покроковий опитувальник для викладачів Одеської театральної школи: як отримати доступ, заповнити рейтингові таблиці й повідомити, що все готово.'
	};
}
