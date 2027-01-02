import { toast } from '#lib/controllers/toast.svelte';

/** Копіює в буфер і каже про це: без сповіщення незрозуміло, чи натискання спрацювало. */
export async function copyText(text: string, done: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
		toast.success(done);
	} catch {
		toast.error('Не вдалося скопіювати в буфер обміну.');
	}
}
