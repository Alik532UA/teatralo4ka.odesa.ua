/** Службові значення з бази — людською мовою. Невідоме показується як є. */
const LABELS: Record<string, string> = {
	'assignment.selfSet': 'викладач обрав групи',
	'assignment.set': 'призначення змінено',
	'backup.manual': 'створено резервну копію',
	'card.generate': 'сформовано табель',
	'cell.change': 'змінено оцінку',
	'change.rejected': 'зміну відхилено',
	'group.save': 'збережено групу',
	'import.apply': 'імпорт списків',
	'login.fail': 'невдалий вхід',
	'login.ok': 'вхід',
	'login.unlock': 'знято блокування',
	'pin.issue': 'видано PIN',
	'pin.resetAll': 'скинуто PIN усім',
	'profile.confirm': 'викладач підтвердив профіль',
	'profile.reportError': 'викладач повідомив про помилку',
	'session.revoke': 'вихід на всіх пристроях',
	'settings.update': 'змінено налаштування',
	'slot.claim': 'взято учня на предмет',
	'slot.resolve': 'вирішено суперечність',
	'slots.confirmNone': 'підтверджено: додаткових предметів немає',
	'student.save': 'збережено учня',
	'teacher.create': 'додано викладача',
	'teacher.update': 'змінено викладача',
	'year.freeze': 'семестр закрито або відкрито',
	active: 'діє',
	pending: 'чекає підтвердження',
	rejected: 'відхилено',
	left: 'вибув',
	open: 'відкрита',
	resolved: 'закрита',
	keepActive: 'лишено поточного',
	both: 'визнано кілька предметів',
	replace: 'замінено активного',
	reject: 'відхилено запит',
	lockout: 'блокування входу',
	success: 'успішно'
};

export function label(value: string): string {
	return LABELS[value] ?? value;
}
