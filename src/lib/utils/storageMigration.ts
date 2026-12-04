import { getStorageKey } from '../config/storage';

/** Marker set once the one-time legacy→prefixed migration has run (avoids re-scanning). */
const MIGRATION_KEY = getStorageKey('__migrated');

const LEGACY_KEYS = [
	// UI/Theme
	'theme', 'backgroundType', 'enableDynamicBackground', 'enableBlurEffect', 'lang', 'debug',
	// Firebase SWR cache
	'homeSettings', 'headerSettings', 'newsPageSettings', 'projectsPageSettings', 'aboutPageSettings',
	// Version
	'app_cache_version',
	// Content views
	'news-view', 'projects-view',
];

/**
 * One-time migration of legacy (unprefixed) localStorage keys to the prefixed
 * format. Must run before controllers/services read storage — wired via the
 * client `init` hook (see src/hooks.client.ts).
 */
export function migrateStorageKeys() {
	if (typeof window === 'undefined') return;
	try {
		const local = window.localStorage;
		if (local.getItem(MIGRATION_KEY)) return;

		for (const key of LEGACY_KEYS) {
			const oldValue = local.getItem(key);
			const newKey = getStorageKey(key);

			// Old keys may belong to another application on the shared origin.
			// Copy only; never delete an unprefixed key without proof of ownership.
			if (oldValue !== null && local.getItem(newKey) === null) {
				local.setItem(newKey, oldValue);
			}
		}

		local.setItem(MIGRATION_KEY, 'true');
	} catch (error) {
		console.warn('[StorageMigration] Legacy keys were not migrated:', error);
	}
}
