import { browser, dev } from '$app/env';

/**
 * Google Analytics 4.
 *
 * The measurement ID sits here rather than in an environment variable: it is
 * public by design — it ships in the page source of every site that uses GA —
 * so hiding it would buy nothing, while a missing CI variable would switch
 * analytics off silently.
 *
 * Replacing the ID with the placeholder turns every export here into a no-op —
 * no script is loaded and nothing is sent — so the file can be carried into a
 * new project without it reporting into this property.
 */
const GA_ID_PLACEHOLDER = 'G-XXXXXXXXXX';
// Annotated as string so the placeholder check below stays a real comparison:
// as literal types TypeScript narrows them and rejects it as always-true.
const GA_ID: string = 'G-W9XXERE0RJ';

// Compared against the whole placeholder rather than searching for a run of
// X's: real measurement IDs can contain them — this one does.
const isConfigured = /^G-[A-Z0-9]{6,}$/.test(GA_ID) && GA_ID !== GA_ID_PLACEHOLDER;

/**
 * Локальне середовище або автоматизований тест (Playwright, Puppeteer тощо).
 * Запобігає засміченню аналітики під час розробки, локального прев'ю та E2E-тестів.
 */
const isTestOrLocal = () => {
	if (!browser || typeof window === 'undefined') return false;
	const hostname = window.location?.hostname ?? '';
	const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
	const isWebDriver = typeof navigator !== 'undefined' && Boolean(navigator.webdriver);
	return isLocal || isWebDriver;
};

const isRatingsRoute = () =>
	browser && typeof window !== 'undefined' && /^\/(?:en\/)?ratings(?:\/|$)/.test(window.location?.pathname ?? '');

// `dev`, `localhost`, автотести та рейтинговий розділ відключають аналітику (NF-09).
const enabled = () => browser && !dev && !isTestOrLocal() && !isRatingsRoute() && isConfigured;

export type AnalyticsEvent =
	| 'section_view'
	| 'contact_click'
	| 'language_change'
	| 'theme_change'
	| 'department_view'
	| 'performance_view'
	| 'service_badge_click';

type EventParams = Record<string, string | number | boolean>;

declare global {
	interface Window {
		dataLayer?: unknown[];
		gtag?: (...args: unknown[]) => void;
	}
}

let started = false;

export function initAnalytics() {
	if (!enabled() || started) return;
	started = true;

	const dataLayer = (window.dataLayer = window.dataLayer ?? []);
	window.gtag = function gtag() {
		// gtag.js reads the raw `arguments` object back off the queue, so this
		// cannot be an arrow function taking rest parameters.
		// eslint-disable-next-line prefer-rest-params
		dataLayer.push(arguments);
	};

	window.gtag('js', new Date());
	// Page views are sent by hand from the root layout: the automatic one fires
	// before the router has settled, and never fires again for the client-side
	// navigation that carries almost all of this site's 38 pages.
	window.gtag('config', GA_ID, { send_page_view: false });

	const script = document.createElement('script');
	script.async = true;
	script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
	document.head.appendChild(script);
}

export function trackPageView() {
	if (!enabled()) return;
	// afterNavigate can fire before onMount, so neither caller may assume the
	// other ran first. initAnalytics is idempotent, and gtag queues into
	// dataLayer until its script arrives.
	initAnalytics();
	const { origin, pathname } = window.location;
	window.gtag?.('event', 'page_view', { page_location: `${origin}${pathname}` });
}

export function track(event: AnalyticsEvent, params: EventParams = {}) {
	if (!enabled()) return;
	initAnalytics();
	window.gtag?.('event', event, params);
}
