import { firestore } from '../firebase/lazy';
import { storage } from './storage';
import { rethrowFriendly } from './firebaseErrors';
import { NewsOverridesSchema, parseOrUndefined } from '../schemas/settings';
import { NO_NEWS_OVERRIDES, type NewsOverrides } from '../utils/newsOverrides';

/**
 * Рішення адмінки про новини, які живуть у коді: приховати або замінити.
 *
 * ## Чому окремий документ, а не поле в `settings/news`
 *
 * Та сама причина, що записана біля `hotNews`: цей документ читає КОЖНА
 * сторінка з переліком новин, а налаштування віджета новин їй не потрібні.
 * Тримати одне в одному означало б тягнути зайве.
 *
 * ## Чому окремий файл, а не `services/settings.ts`
 *
 * Той файл стоїть на своїй стелі розміру (число тримає `CEILINGS` у
 * `src/structure.test.ts` — тут воно не переписується), і дописати сюди ще
 * один розділ означало б підняти її заради коду, який має власну
 * відповідальність. Читається він тим самим способом і тими самими правилами.
 *
 * ## Кеш
 *
 * Як і решта налаштувань: спершу віддається збережене в браузері, потім
 * оновлюється з бази. Перелік новин через це не блимає — приховане лишається
 * прихованим із першого кадру.
 */

const SITE_PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';
const КЕШ = 'newsOverrides';

/** Збережене в браузері — щоб перший кадр уже знав про приховані новини. */
export function getCachedNewsOverrides(): NewsOverrides | null {
	try {
		return storage.getJSON<NewsOverrides>(
			КЕШ,
			(value): value is NewsOverrides => NewsOverridesSchema.safeParse(value).success
		) ?? null;
	} catch {
		/* пошкоджений кеш — читаємо з бази */
		return null;
	}
}

function розібрати(сире: unknown): NewsOverrides {
	const перевірене = parseOrUndefined(NewsOverridesSchema, сире);
	return { hidden: перевірене?.hidden ?? [], replacedBy: перевірене?.replacedBy ?? {} };
}

function запамʼятати(дані: NewsOverrides): void {
	try {
		storage.setJSON(КЕШ, дані);
	} catch {
		/* квота або SSR — не критично */
	}
}

/** Те саме читання для адмінки: збій кидається, бо «порожньо» тут означало б інше. */
export async function getNewsOverridesStrict(): Promise<NewsOverrides> {
	const { db, doc, getDoc } = await firestore();
	const знімок = await getDoc(doc(db, 'projects', SITE_PROJECT_ID, 'settings', 'newsOverrides'));
	if (!знімок.exists()) return NO_NEWS_OVERRIDES;
	const дані = розібрати(знімок.data());
	запамʼятати(дані);
	return дані;
}

/**
 * Читання ПУБЛІЧНЕ: правила дозволяють `settingId == 'newsOverrides'`.
 *
 * Помилка не кидається далі: перелік новин мусить працювати й тоді, коли
 * документа немає (його ще не створювали) або база недосяжна. Порожні
 * перевизначення означають «показуємо все», а не «сайт зламався».
 */
export async function getNewsOverrides(): Promise<NewsOverrides> {
	try {
		return await getNewsOverridesStrict();
	} catch (error) {
		console.warn('Новини: перевизначення недоступні, показуємо все', error);
		return NO_NEWS_OVERRIDES;
	}
}

/**
 * Змінити перевизначення — лише для адміністратора (правила: `canManageSettings`).
 *
 * Зміна застосовується до того, що лежить у базі ЗАРАЗ, а не до того, що сторінка
 * прочитала колись: інакше одна прихована новина повертала б на сайт решту.
 */
export async function changeNewsOverrides(
	зміна: (поточні: NewsOverrides) => NewsOverrides
): Promise<NewsOverrides> {
	const { db, doc, runTransaction, serverTimestamp } = await firestore();
	const посилання = doc(db, 'projects', SITE_PROJECT_ID, 'settings', 'newsOverrides');
	try {
		const нові = await runTransaction(db, async (tx) => {
			const знімок = await tx.get(посилання);
			const результат = зміна(знімок.exists() ? розібрати(знімок.data()) : NO_NEWS_OVERRIDES);
			tx.set(посилання, { ...результат, updatedAt: serverTimestamp() });
			return результат;
		});
		запамʼятати(нові);
		return нові;
	} catch (error) {
		console.error('Новини: не вдалося зберегти перевизначення', error);
		rethrowFriendly(error);
	}
}
