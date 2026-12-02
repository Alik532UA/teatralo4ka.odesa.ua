import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';

/**
 * Обгортка над `asset()` для динамічних шляхів із даних або шаблонів.
 *
 * У SvelteKit 3 `asset()` приймає лише вузький літеральний тип `AssetPath` без
 * початкового `/` і кидає попередження `asset_leading_slash` у dev, якщо рядок
 * починається зі слеша. Ця функція приводить шлях до очікуваного формату в
 * одному місці, а статичні літерали й далі викликають `asset()` напряму.
 */
export function staticAsset(path: string): string {
	return asset((path.startsWith('/') ? path.slice(1) : path) as AssetPath);
}
