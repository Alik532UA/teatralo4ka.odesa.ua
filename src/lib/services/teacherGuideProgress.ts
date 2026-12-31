import { initialState, normalizeState, type GuideState } from '../data/teacherGuideFlow';
import { errorLogger } from './errorLogger';
import { storage } from './storage';

/**
 * Збереження місця викладача в опитувальнику.
 *
 * Сховище браузера, а не база: нічого, крім кроку й галочок, не зберігається, а
 * дані нікому, окрім самого викладача, не потрібні. Ключ іде через фасад
 * `storage`, тобто отримує префікс проєкту й не кидає за жодних обставин
 * (STORAGE-NAMESPACE-v10). Імені, пошти й груп тут немає: їх викладач вводить
 * лише в текст повідомлення, і воно нікуди не зберігається.
 */

const PROGRESS_KEY = 'teacher_guide_progress';

export function loadProgress(): GuideState {
	const raw = storage.get(PROGRESS_KEY);
	if (!raw) return initialState();
	try {
		return normalizeState(JSON.parse(raw));
	} catch (e) {
		errorLogger.logWarning('місце в опитувальнику не прочитано', { component: 'teacher-guide' }, e);
		return initialState();
	}
}

export function saveProgress(state: GuideState): boolean {
	return storage.set(PROGRESS_KEY, JSON.stringify(state));
}

export function clearProgress(): void {
	storage.remove(PROGRESS_KEY);
}
