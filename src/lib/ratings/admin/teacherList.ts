/** Фільтри списку викладачів і текст, який адмін надсилає викладачеві разом із PIN. */
export type TeacherState = 'ready' | 'nopin' | 'off';
export type TeacherFilter = 'all' | TeacherState;

export const TEACHER_FILTERS: Array<{ id: TeacherFilter; label: string }> = [
	{ id: 'all', label: 'Усі' },
	{ id: 'nopin', label: 'Без PIN' },
	{ id: 'ready', label: 'Можуть входити' },
	{ id: 'off', label: 'Відключені' }
];

interface Person {
	displayName: string;
	active: boolean;
	hasPin: boolean;
}

export function teacherState(teacher: Person): TeacherState {
	if (!teacher.active) return 'off';
	return teacher.hasPin ? 'ready' : 'nopin';
}

/** Апостроф у прізвищах набирають по-різному, тож пошук його не розрізняє. */
const fold = (text: string): string => text.toLocaleLowerCase('uk').replace(/['’ʼ`]/g, '');

export function filterTeachers<T extends Person>(list: readonly T[], filter: TeacherFilter, query: string): T[] {
	const needle = fold(query.trim());
	return list.filter(
		(t) => (filter === 'all' || teacherState(t) === filter) && (!needle || fold(t.displayName).includes(needle))
	);
}

export function inviteMessage(name: string, pin: string, loginUrl: string): string {
	return `${name}, ваш PIN для рейтингових оцінок ОТШ: ${pin}\nУвійти: ${loginUrl} — оберіть себе у списку й введіть PIN.`;
}
