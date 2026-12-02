import { dev } from '$app/env';
import type { HandleClientError } from '@sveltejs/kit/hooks';
import { migrateStorageKeys } from '#lib/utils/storageMigration';
import { storage } from '#lib/services/storage';
import { errorLogger } from '#lib/services/errorLogger';
import { errorToMessageKey } from '#lib/errors';

/**
 * Telemetry endpoint for CSP validation (OBSERVABILITY-v9 § 1.5):
 * - https://*.sentry.io
 * - https://*.ingest.sentry.io
 */
const DSN = (import.meta.env?.PUBLIC_SENTRY_DSN as string | undefined) || '';
const sentryPkg = '@sentry/sveltekit';

interface SentryClient {
	init: (options: Record<string, unknown>) => void;
	captureException: (error: unknown, context?: Record<string, unknown>) => void;
}

const tracker: Promise<SentryClient | null> | null =
	DSN && !dev
		? import(/* @vite-ignore */ sentryPkg)
				.then((module: unknown) => {
					const Sentry = module as SentryClient;
					Sentry.init({
						dsn: DSN,
						enabled: !dev,
						tracesSampleRate: 0.1,
						replaysSessionSampleRate: 0.0,
						replaysOnErrorSampleRate: 1.0,
						environment: import.meta.env.MODE,
						ignoreErrors: ['AbortError', 'Failed to fetch', 'ResizeObserver loop'],
						beforeSend(event: Record<string, unknown>) {
							const req = event.request as Record<string, Record<string, unknown>> | undefined;
							if (req?.headers) {
								delete req.headers['authorization'];
								delete req.headers['cookie'];
							}
							return event;
						}
					});
					return Sentry;
				})
				.catch(() => null)
		: null;

export function init() {
	migrateStorageKeys();
	storage.remove('adults_section_revealed');
}

export const handleError: HandleClientError = async ({ kind, error, event }) => {
	if (kind === 'framework' && error.status === 404) return;

	const status = kind === 'framework' ? error.status : undefined;
	const message =
		kind === 'framework' || kind === 'app'
			? error.message
			: error instanceof Error
				? error.message
				: String(error);

	const _key = errorToMessageKey(error);
	const normalized = error instanceof Error ? error : new Error(message);
	// logService.error: errorLogger.logError handles writing to cache
	const errorId = errorLogger.logError(normalized, {
		component: 'client-unhandled',
		page: event?.url?.pathname
	});

	if (tracker) {
		const Sentry = await tracker;
		Sentry?.captureException(error, { extra: { route: event?.url?.pathname, kind, status, message, errorId } });
	}

	return { message: 'Something went wrong', errorId };
};
