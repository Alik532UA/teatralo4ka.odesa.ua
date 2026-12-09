import { defaultCustomRange, type PeriodPreset } from './submissionsHistory';

export type SubmissionsViewTab = 'queue' | 'history';
export type SubmissionsQueueFilter = 'all' | 'new' | 'graduate' | 'student' | 'approved' | 'rejected';
export type HistoryVariantFilter = 'all' | 'graduate' | 'student';
export type HistorySortOrder = 'desc' | 'asc';

export interface HistoryUrlState {
	preset: PeriodPreset;
	customFrom: string;
	customTo: string;
	variant: HistoryVariantFilter;
	order: HistorySortOrder;
	uniquePeople: boolean;
	includeRejected: boolean;
	master: string | null;
}

export interface SubmissionsUrlState {
	tab: SubmissionsViewTab;
	filter: SubmissionsQueueFilter;
	selectedId: string | null;
	history: HistoryUrlState;
}

const VALID_QUEUE_FILTERS: readonly SubmissionsQueueFilter[] = [
	'all',
	'new',
	'graduate',
	'student',
	'approved',
	'rejected'
];
const VALID_PERIODS: readonly PeriodPreset[] = [
	'30d',
	'thisMonth',
	'prevMonth',
	'7d',
	'all',
	'custom'
];
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Розбирає query-параметри сторінки `/admin/submissions/` у початковий стан вкладок та фільтрів. */
export function parseSubmissionsUrlState(
	params: Pick<URLSearchParams, 'get'>,
	defaultRange = defaultCustomRange(30)
): SubmissionsUrlState {
	const rawTab = params.get('tab');
	const rawFilter = params.get('filter');
	const rawId = params.get('id');
	const rawPeriod = params.get('period');
	const rawFrom = params.get('from');
	const rawTo = params.get('to');
	const rawVariant = params.get('variant');
	const rawOrder = params.get('order');
	const rawUnique = params.get('unique');
	const rawRejected = params.get('rejected');
	const rawMaster = params.get('master');

	return {
		tab: rawTab === 'history' ? 'history' : 'queue',
		filter: VALID_QUEUE_FILTERS.includes(rawFilter as SubmissionsQueueFilter)
			? (rawFilter as SubmissionsQueueFilter)
			: 'all',
		selectedId: rawId?.trim() || null,
		history: {
			preset: VALID_PERIODS.includes(rawPeriod as PeriodPreset)
				? (rawPeriod as PeriodPreset)
				: '30d',
			customFrom: rawFrom && ISO_DATE_RE.test(rawFrom) ? rawFrom : defaultRange.from,
			customTo: rawTo && ISO_DATE_RE.test(rawTo) ? rawTo : defaultRange.to,
			variant:
				rawVariant === 'graduate' || rawVariant === 'student' ? rawVariant : 'all',
			order: rawOrder === 'asc' ? 'asc' : 'desc',
			uniquePeople: rawUnique === '1' || rawUnique === 'true',
			includeRejected: rawRejected === '1' || rawRejected === 'true',
			master: rawMaster?.trim() || null
		}
	};
}

/** Серіалізує стан сторінки `/admin/submissions/` у query-рядок без дефолтних значень. */
export function buildSubmissionsUrlQuery(state: SubmissionsUrlState): string {
	const p = new URLSearchParams();
	if (state.tab === 'history') {
		p.set('tab', 'history');
		if (state.history.preset !== '30d') p.set('period', state.history.preset);
		if (state.history.preset === 'custom') {
			if (state.history.customFrom) p.set('from', state.history.customFrom);
			if (state.history.customTo) p.set('to', state.history.customTo);
		}
		if (state.history.variant !== 'all') p.set('variant', state.history.variant);
		if (state.history.order !== 'desc') p.set('order', state.history.order);
		if (state.history.uniquePeople) p.set('unique', '1');
		if (state.history.includeRejected) p.set('rejected', '1');
		if (state.history.master) p.set('master', state.history.master);
	} else {
		if (state.filter !== 'all') p.set('filter', state.filter);
		if (state.selectedId) p.set('id', state.selectedId);
	}
	return p.toString();
}
