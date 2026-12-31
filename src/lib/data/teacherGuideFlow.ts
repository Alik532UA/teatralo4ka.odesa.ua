import { DUTIES, REQUIRED_VIDEO_IDS, SHOWN_VIDEOS, type GuideRole } from './teacherGuide';

/**
 * Послідовність кроків опитувальника для викладачів: чиста логіка без DOM.
 *
 * Дерево рішень (стрілка = кнопка, яку натискає викладач):
 *
 *   start ──«Так»─────────────────────► hub ─► remind ─┐
 *     │                                   └──────────────► fill ─► (майстер) check ─► report
 *     └─«Ні» / «Не знаю, що це» ─► videos ─► access ─► fill        └─► (не майстер) ─────► report
 *
 * Номер кроку, який бачить викладач, рахується окремо (`progressOf`): `remind` і
 * `check` — не окремі кроки, а продовження «hub» і «fill», тож «з N» не змінюється
 * від того, що саме натиснули.
 *
 * Стан зберігається в браузері викладача (`services/teacherGuideProgress.ts`),
 * тож повернувшись через день, він бачить той самий крок. Те, що зберігається,
 * НЕ довіряється: `normalizeState` відкидає все, чого немає в поточних даних
 * (відео, яке прибрали, обов'язок, який перейменували), і не впускає крок, для
 * якого бракує відповідей.
 */

export type GuideStep = 'start' | 'videos' | 'access' | 'hub' | 'remind' | 'fill' | 'check' | 'report';
export type Experience = 'yes' | 'no' | 'unknown';

export interface GuideState {
	step: GuideStep;
	experience: Experience | null;
	/** Ключі переглянутих відео (`GuideVideo.id`). */
	watched: string[];
	/** Викладач натиснув «Я заповнив(ла) форму» — на кроці «fill» з'являється пояснення про очікування доступу. */
	requested: boolean;
	role: GuideRole | null;
	/** Ключі підтверджених обов'язків (`GuideDuty.id`) поточної ролі. */
	duties: string[];
}

export const STEPS: readonly GuideStep[] = [
	'start',
	'videos',
	'access',
	'hub',
	'remind',
	'fill',
	'check',
	'report'
];

export function initialState(): GuideState {
	return { step: 'start', experience: null, watched: [], requested: false, role: null, duties: [] };
}

/** Куди веде відповідь на перше питання. «Не знаю, що це» ведеться як «ні»: краще показати зайве. */
export function afterStart(experience: Experience): GuideStep {
	return experience === 'yes' ? 'hub' : 'videos';
}

/** Усі обов'язкові відео позначені. */
export function videosDone(watched: readonly string[]): boolean {
	return REQUIRED_VIDEO_IDS.every((id) => watched.includes(id));
}

export function dutiesDone(role: GuideRole | null, duties: readonly string[]): boolean {
	if (!role) return false;
	return DUTIES[role].every((d) => duties.includes(d.id));
}

/** Після «Я все заповнив(ла)»: майстер курсу ще перевіряє всю таблицю, решта одразу пише. */
export function afterFill(role: GuideRole): GuideStep {
	return role === 'master' ? 'check' : 'report';
}

/** Крок «Назад»: повертає туди, звідки прийшли, а не просто на попередній у списку. */
export function previousStep(state: GuideState): GuideStep {
	switch (state.step) {
		case 'videos':
			return 'start';
		case 'access':
			return 'videos';
		case 'hub':
			return 'start';
		case 'remind':
			return 'hub';
		case 'fill':
			return state.experience === 'yes' ? 'hub' : 'access';
		case 'check':
			return 'fill';
		case 'report':
			return state.role === 'master' ? 'check' : 'fill';
		default:
			return 'start';
	}
}

/** Крок, на якому має сенс показувати «Почати спочатку». */
export function canRestart(state: GuideState): boolean {
	return state.step !== 'start';
}

const KNOWN_VIDEOS = new Set(SHOWN_VIDEOS.map((v) => v.id));
const EXPERIENCES: readonly Experience[] = ['yes', 'no', 'unknown'];
const ROLES: readonly GuideRole[] = ['master', 'teacher'];

function onlyStrings(value: unknown): string[] {
	return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];
}

/**
 * Приводить те, що лежало в сховищі, до безпечного стану. Сховище може містити
 * будь-що (стара форма, ручна правка, чужий скрипт), тому поле перевіряється
 * поштучно, а не відкидається разом з усім станом.
 */
export function normalizeState(raw: unknown): GuideState {
	const fresh = initialState();
	if (typeof raw !== 'object' || raw === null) return fresh;
	const r = raw as Record<string, unknown>;

	const experience = EXPERIENCES.includes(r.experience as Experience)
		? (r.experience as Experience)
		: null;
	const role = ROLES.includes(r.role as GuideRole) ? (r.role as GuideRole) : null;
	const watched = onlyStrings(r.watched).filter((id) => KNOWN_VIDEOS.has(id));
	const dutyIds = new Set((role ? DUTIES[role] : []).map((d) => d.id));
	const duties = onlyStrings(r.duties).filter((id) => dutyIds.has(id));
	const requested = r.requested === true;

	let step: GuideStep = STEPS.includes(r.step as GuideStep) ? (r.step as GuideStep) : 'start';
	// Крок без відповідей, на яких він стоїть, — це зіпсований стан: не пускаємо вперед.
	const needsExperience = step !== 'start';
	const needsNewcomer = step === 'videos' || step === 'access';
	const needsReturning = step === 'hub' || step === 'remind';
	const needsRole = step === 'check' || step === 'report';
	if (needsExperience && !experience) step = 'start';
	else if (needsNewcomer && experience === 'yes') step = 'start';
	else if (needsReturning && experience !== 'yes') step = 'fill';
	else if (needsRole && !role) step = 'fill';

	return { step, experience, watched, requested, role, duties };
}

export interface ProgressStep {
	/** Збігається з екраном, на який веде натискання (`GuideStep`). */
	id: GuideStep;
	label: string;
}

export interface Progress {
	steps: readonly ProgressStep[];
	/** Номер поточного кроку в `steps`, з нуля. */
	current: number;
}

const NEWCOMER_PATH: readonly ProgressStep[] = [
	{ id: 'start', label: 'Питання' },
	{ id: 'videos', label: 'Відео' },
	{ id: 'access', label: 'Доступ' },
	{ id: 'fill', label: 'Таблиці' },
	{ id: 'report', label: 'Повідомлення' }
];

const RETURNING_PATH: readonly ProgressStep[] = [
	{ id: 'start', label: 'Питання' },
	{ id: 'hub', label: 'Вибір' },
	{ id: 'fill', label: 'Таблиці' },
	{ id: 'report', label: 'Повідомлення' }
];

/** Екран → пункт степера: `remind` належить «Вибору», `check` — «Таблицям». */
const PROGRESS_ID: Record<GuideStep, GuideStep> = {
	start: 'start',
	videos: 'videos',
	access: 'access',
	hub: 'hub',
	remind: 'hub',
	fill: 'fill',
	check: 'fill',
	report: 'report'
};

/**
 * Що показує степер зверху. Поки викладач не відповів на перше питання, показано
 * довший шлях (для нових): тим, хто відповість «так», кроків стане менше, а не
 * більше, і це приємніше за протилежне.
 */
export function progressOf(state: GuideState): Progress {
	const steps = state.experience === 'yes' ? RETURNING_PATH : NEWCOMER_PATH;
	const index = steps.findIndex((s) => s.id === PROGRESS_ID[state.step]);
	return { steps, current: Math.max(0, index) };
}

/**
 * Куди веде натискання на пункт степера. Лише назад, на вже пройдений крок:
 * вперед степером не пускаємо, бо відео мусять бути позначені, а форма подана,
 * перш ніж просити доступ. Поточний і майбутні пункти повертають `null`.
 */
export function jumpTarget(state: GuideState, id: string): GuideStep | null {
	const { steps, current } = progressOf(state);
	const index = steps.findIndex((s) => s.id === id);
	return index >= 0 && index < current ? steps[index].id : null;
}
