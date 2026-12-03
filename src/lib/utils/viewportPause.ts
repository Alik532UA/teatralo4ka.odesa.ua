import { browser } from '$app/env';

/**
 * Повідомляє карусель / слайдшоу про присутність секції у в'юпорті.
 *
 * Поки секція поза екраном (наприклад, читач гортає низ сторінки або стоїть
 * на шві зацикленої головної), її автопрокрутка стає на паузу — жива смуга
 * не тікає вперед за спиною мертвого клону в `.endless-runway`.
 */
export function observeInViewport(setInView: (visible: boolean) => void) {
	return (node: HTMLElement) => {
		if (!browser || typeof IntersectionObserver === 'undefined') {
			setInView(true);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => setInView(entries.some((entry) => entry.isIntersecting)),
			{ threshold: 0 }
		);
		observer.observe(node);
		return () => observer.disconnect();
	};
}
