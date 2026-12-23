import { beforeNavigate } from '$app/navigation';

/** Питає перед відходом зі сторінки, доки `isDirty()` істинне. */
export function warnOnUnsaved(isDirty: () => boolean, question: () => string) {
	beforeNavigate((navigation) => {
		if (!isDirty()) return;
		// Зміна вкладки лише переписує адресу — сторінка та сама, стан лишається.
		if (navigation.type !== 'leave' && navigation.to?.route.id === navigation.from?.route.id) return;
		// Закриття вкладки: `cancel()` вмикає системний запит браузера.
		if (navigation.type === 'leave') navigation.cancel();
		else if (!window.confirm(question())) navigation.cancel();
	});
}

/**
 * Не дає мовчки втратити незбережені зміни форми.
 *
 * Зліпок стану береться з ПЕРШОГО дотику до форми (`arm`), а не з моменту
 * монтування: доти ефекти самої форми й редактор тексту ще дорівнюють поля, і
 * порівняння з раннім зліпком питало б про зміни, яких людина не робила.
 *
 * Викликати під час ініціалізації компонента — інакше `beforeNavigate` не
 * зареєструється.
 */
export function createUnsavedGuard(snapshot: () => string, question: () => string) {
	let baseline: string | null = null;

	const isDirty = () => baseline !== null && snapshot() !== baseline;

	warnOnUnsaved(isDirty, question);

	return {
		arm() {
			baseline ??= snapshot();
		},
		/** Стан записано. Повертає скасування — на випадок, якщо запис не вдався. */
		markSaved() {
			const previous = baseline;
			baseline = snapshot();
			return () => {
				baseline = previous;
			};
		}
	};
}
