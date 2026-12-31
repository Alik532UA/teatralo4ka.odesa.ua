// ssr = true щоб у статичному HTML завжди були <title> та <meta name="robots" content="noindex, nofollow">.
// Усі звернення до Firebase, IndexedDB і браузерних API виконуються виключно після onMount.
export const ssr = true;
export const prerender = true;
export const trailingSlash = 'always';

export function load() {
	return {
		hidden: true,
		seoTitle: 'Рейтингові оцінки | Одеська театральна школа',
		seoDescription: 'Закритий розділ рейтингових оцінок Одеської театральної школи.'
	};
}
