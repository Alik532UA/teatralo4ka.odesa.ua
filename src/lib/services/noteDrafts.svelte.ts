import { SvelteMap } from 'svelte/reactivity';
import type { GraduateSubmission } from '#lib/schemas/submissions';

type Noted = Pick<GraduateSubmission, 'id' | 'moderatorNote'>;

/**
 * Незбережені нотатки модератора — по одній на заявку, тож перехід до іншої заявки
 * чи оновлення переліку їх не губить.
 */
export class NoteDrafts {
	#drafts = new SvelteMap<string, string>();

	/** Чи є бодай одна незбережена нотатка. */
	get pending(): boolean {
		return this.#drafts.size > 0;
	}

	has(item: Noted): boolean {
		return item.id !== undefined && this.#drafts.has(item.id);
	}

	/** Текст для поля: незбережене, а як його немає — те, що в базі. */
	textFor(item: Noted): string {
		return (item.id && this.#drafts.get(item.id)) ?? item.moderatorNote ?? '';
	}

	edit(item: Noted, text: string): void {
		if (!item.id) return;
		if (text === (item.moderatorNote ?? '')) this.#drafts.delete(item.id);
		else this.#drafts.set(item.id, text);
	}

	/** `sent` записано в базу; дописане під час запису лишається незбереженим. */
	saved(id: string, sent: string): void {
		if (this.#drafts.get(id)?.trim() === sent) this.#drafts.delete(id);
	}

	forget(id: string): void {
		this.#drafts.delete(id);
	}
}
