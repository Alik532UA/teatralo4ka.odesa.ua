/**
 * Стан адмінки в адресі сторінки: вкладка, рік, семестр і те, що відкрито всередині
 * вкладки. Оновлення сторінки й кнопка «назад» повертають туди ж.
 */
export const ADMIN_TABS = [
	'overview',
	'stats',
	'conflicts',
	'teachers',
	'groups',
	'assignments',
	'import',
	'audit',
	'security',
	'settings',
	'tools'
] as const;

export type AdminTab = (typeof ADMIN_TABS)[number];

export interface AdminView {
	tab: AdminTab;
	year: string | null;
	sem: 1 | 2 | null;
	/** Код вибраної групи на вкладці «Групи й учні». */
	group: string | null;
	/** Підвкладка чи фільтр усередині вкладки. Пошук сюди не пишеться: це прізвища. */
	view: string | null;
}

export function readView(search: string): AdminView {
	const params = new URLSearchParams(search);
	const tab = params.get('tab') as AdminTab;
	const sem = params.get('sem');
	const year = params.get('year');
	return {
		tab: ADMIN_TABS.includes(tab) ? tab : 'overview',
		year: year && /^\d{4}-\d{4}$/.test(year) ? year : null,
		sem: sem === '1' ? 1 : sem === '2' ? 2 : null,
		group: params.get('group'),
		view: params.get('view')
	};
}

/** Перехід на іншу вкладку забуває вибір усередині попередньої. */
export function changeView(current: AdminView, patch: Partial<AdminView>): AdminView {
	const otherTab = patch.tab !== undefined && patch.tab !== current.tab;
	return { ...current, ...(otherTab ? { group: null, view: null } : {}), ...patch };
}

export function viewQuery(view: AdminView): string {
	const params = new URLSearchParams();
	if (view.tab !== 'overview') params.set('tab', view.tab);
	if (view.year) params.set('year', view.year);
	if (view.sem) params.set('sem', String(view.sem));
	if (view.group) params.set('group', view.group);
	if (view.view) params.set('view', view.view);
	const query = params.toString();
	return query ? `?${query}` : '';
}
