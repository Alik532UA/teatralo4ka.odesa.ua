/**
 * Global prefix for all storage keys (localStorage, sessionStorage, etc.)
 * This is CRITICAL for isolation when multiple projects are hosted on the same domain (e.g., GitHub Pages).
 * Each project MUST have a unique prefix.
 */
export const PROJECT_PREFIX = 'teatralo4ka_';
export function storagePrefixFor(environment: string): string {
	return environment === 'prod' ? PROJECT_PREFIX : `${PROJECT_PREFIX.slice(0, -1)}-${environment}_`;
}

const ENV = import.meta.env.VITE_ENV ?? (import.meta.env.DEV ? 'dev' : 'prod');

export const STORAGE_PREFIX = storagePrefixFor(ENV);

/**
 * Utility to get a prefixed storage key.
 * Always use this instead of hardcoded strings for localStorage/sessionStorage.
 */
export function getStorageKey(key: string): string {
    return STORAGE_PREFIX + key;
}
