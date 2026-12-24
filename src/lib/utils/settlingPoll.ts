/**
 * Опитування геометрії, яке замовкає, коли нічого не міняється.
 *
 * Картка випускника лежить поверх галактики з п'ятьмастами анімованими зірками.
 * Там навіть ЧИТАННЯ розмірів змушує браузер перерахувати їх усі, а запис того
 * самого значення ще й просить кадр. Тому:
 *
 * - пишеться лише те, що змінилося (`changed`);
 * - коли геометрія стоїть `SETTLE_TICKS` опитувань поспіль, читати перестаємо
 *   (`due`) до наступної події: вміст, кінець переходу, розмір вікна, курсор.
 */
const SETTLE_TICKS = 5;
const WAKE_EVENTS = ['load', 'transitionend', 'animationend', 'toggle', 'pointerenter'];

export function settlingPoll(node: HTMLElement) {
	let written = '';
	let quiet = 0;
	const wake = () => {
		quiet = 0;
	};
	/* Чужий перехід цікавий, лише якщо він рухає нас: відкриття вікна, картки. */
	const wakeIfMoved = (e: Event) => {
		if (e.target instanceof Node && e.target.contains(node)) wake();
	};

	for (const name of WAKE_EVENTS) node.addEventListener(name, wake, true);
	window.addEventListener('transitionend', wakeIfMoved, true);
	window.addEventListener('animationend', wakeIfMoved, true);
	window.addEventListener('resize', wake);
	const mutations = typeof MutationObserver !== 'undefined' ? new MutationObserver(wake) : null;
	mutations?.observe(node, { subtree: true, childList: true, characterData: true, attributes: true });

	return {
		wake,
		/** Чи варто читати геометрію цього разу. */
		due: () => quiet < SETTLE_TICKS,
		/** Чи відрізняється щойно порахована геометрія від записаної. */
		changed(next: string) {
			if (next === written) {
				quiet++;
				return false;
			}
			written = next;
			quiet = 0;
			return true;
		},
		/** Записане більше не дійсне: наступний підрахунок пишеться цілком. */
		forget() {
			written = '';
			quiet = 0;
		},
		destroy() {
			mutations?.disconnect();
			for (const name of WAKE_EVENTS) node.removeEventListener(name, wake, true);
			window.removeEventListener('transitionend', wakeIfMoved, true);
			window.removeEventListener('animationend', wakeIfMoved, true);
			window.removeEventListener('resize', wake);
		}
	};
}

/**
 * Вмикає чи вимикає власний повзунок, пишучи лише те, що справді міняється.
 * Повертає `true`, коли видимість доріжки змінилася.
 */
export function syncScrollMode(node: HTMLElement, track: HTMLElement, active: boolean): boolean {
	if (node.classList.contains('custom-scroll-container') !== active) {
		node.classList.toggle('custom-scroll-container', active);
	}
	const display = active ? '' : 'none';
	if (track.style.display === display) return false;
	track.style.display = display;
	return true;
}

/** Відступ зверху й правий край вузла відносно того, в якому стоїть доріжка: `"top right"`. */
export function parentOffset(node: HTMLElement, mountTarget: HTMLElement): string {
	const own = node.getBoundingClientRect();
	const target = mountTarget.getBoundingClientRect();
	return `${own.top - target.top} ${own.left - target.left + node.offsetWidth}`;
}
