import { SvelteURL } from 'svelte/reactivity';

/** Службові параметри, які не повинні потрапляти в QR-код для іншого пристрою. */
const STRIPPED_PARAMS = ['stand', 'debug', 'hotkeys'] as const;

/**
 * Будує URL для QR-коду на основі поточної адреси, зберігаючи шлях і параметри
 * перегляду, але прибираючи службові параметри стенда/налагодження.
 */
export function buildQrTargetUrl(rawUrl: string): string {
	try {
		const url = new SvelteURL(rawUrl);
		for (const param of STRIPPED_PARAMS) {
			url.searchParams.delete(param);
		}
		return url.toString();
	} catch {
		return rawUrl;
	}
}
