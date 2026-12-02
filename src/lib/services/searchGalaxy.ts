import { staticAsset } from '#lib/utils/asset';
import {
	LINKED_GRADUATES,
	getGraduationYears,
	graduateAddress,
	graduatePhoto,
	graduateProfilePath
} from '#lib/data/graduates';
import { PLAYS, playPath } from '#lib/data/plays';
import { GROUPS, groupProfilePath } from '#lib/data/groups';
import { FESTIVALS, festivalPath } from '#lib/data/festivals';
import { INSTITUTIONS, institutionPath } from '#lib/data/institutions';
import { THEATRES, theatrePath } from '#lib/data/theatres';
import { MASTERS, masterProfilePath } from '#lib/data/masters';
import { EXPERTS, expertPath } from '#lib/data/experts';
import { FRIENDS, FRIENDS_DIR } from '#lib/data/friends';
import { isMasterListed } from '#lib/config/mastersVisibility';
import type { SearchEntry } from '#lib/utils/siteSearch';

/**
 * Галактика в пошуку по сайту: люди, вистави, курси, фестивалі, заклади, театри.
 *
 * ## Навіщо окремий модуль, а не рядки в `searchIndex`
 *
 * Не заради порядку, а заради ваги. `SearchOverlay` імпортується шапкою, тобто
 * лежить у критичному шляху КОЖНОЇ сторінки; реєстри ж великі — самі лише
 * випускники важать близько 150 КБ сирого JSON, вистави ще більше. Якби ці
 * імпорти стояли в `searchIndex`, вони приїжджали б до кожного відвідувача
 * головної, який пошуку й не відкривав.
 *
 * Тому модуль підвантажується `import()`-ом у мить, коли накладку відкрили —
 * тим самим прийомом, яким сторінка галактики вантажить вікно оголошення. Поки
 * реєстри їдуть, пошук уже працює по сторінках і новинах.
 *
 * ## Кого сюди НЕ беремо
 *
 * Рівень `direct` — і тільки його. Це «таємний агент» із моделі видимості
 * (`config/visibility.ts`): сторінка жива, але не показується НІДЕ, і знайти її
 * можна лише прямим посиланням. Саме цього й просили для Володимира Захарченка,
 * і саме це правило його й береже.
 *
 * ## Чому `linked` тепер У пошуку
 *
 * Доти сюди йшов лише `listed` плюс окремо учні. Автор 2026-09-08 запитав, чому
 * пошук не знаходить Віктора Фурдуя — він `linked` і стоїть на
 * сторінці фестивалю «Південні маски» 2009. Заміряно по всіх п'ятьох `linked`
 * не-учнях: КОЖЕН із них уже показаний на публічній сторінці — четверо на
 * фестивалях, один у складі вистави. Тобто виключення з пошуку нічого не
 * ховало: ім'я й так видно, просто власний пошук сайту знаходив гірше, ніж
 * очі.
 *
 * Модель видимості говорить про `linked` дослівно: «не в переліку, але скрізь,
 * де на людину є зв'язок». Пошук за іменем — це і є випадок «знаю ім'я, дайте
 * сторінку», а не перелік. Тому тепер джерело одне — `LINKED_GRADUATES`, тобто
 * всі, крім `direct`; окремий рядок для учнів зник разом із винятком, бо учні
 * потрапляють сюди тим самим загальним правилом.
 *
 * Сторінки статистики й бета-чеклиста в реєстрах не живуть узагалі, тож
 * виключати їх нема де: вони й далі поза пошуком.
 *
 * ## Текст анкет
 *
 * Реєстри дають лише ШАПКИ — ім'я, назву, рік. Те, що всередині анкети (ролі,
 * вистави, біографія), лежить окремими файлами й приїжджає покажчиком
 * `services/searchProfiles`, який кладеться сюди параметром. Розбір, чому це
 * додатковий текст, а не власні записи, — там же.
 */

/**
 * Підпис за видом людини — те саме слово, що на її сторінці.
 *
 * Без цього всі йшли як «випуск»: Віктор Фурдуй, який відділення не закінчував,
 * підписувався випускником рівно в тому рядку, де людина перевіряє, чи то саме
 * той, кого вона шукає.
 */
const ПІДПИС: Record<string, string> = {
	student: 'учень школи, навчається',
	attended: 'навчався в школі',
	friend: 'друг школи',
	intensiveCourse: 'інтенсивний курс',
	festivalGuest: 'участь у фестивалі'
};

/** Рік, портрет і короткий підпис людини для пошуку. */
function людина(
	запис: {
		name: string;
		graduationYear: number | null;
		graduationYears?: readonly number[];
		kind?: string;
		code?: string;
		slug: string;
		hasPhoto?: boolean;
	},
	підпис: string
): SearchEntry {
	const years = getGraduationYears(запис);
	const рік = years.length > 0 ? `${підпис} ${years.join(', ')}` : підпис;
	return {
		id: `person:${запис.slug}`,
		title: запис.name,
		href: `${graduateProfilePath(graduateAddress(запис))}/`,
		kind: запис.kind === 'student' ? 'student' : 'graduate',
		subtitle: рік,
		avatar: запис.hasPhoto ? graduatePhoto(запис.slug, 96) : undefined,
		text: рік
	};
}

/**
 * @param текстАнкет Додатковий текст із `services/searchProfiles`, ключ — `id`
 * запису. Дописується до наявного запису, а не додає новий рядок: інакше людина
 * з'являлася б у результатах двічі.
 */
export function galaxyEntries(
	текстАнкет?: ReadonlyMap<string, string>,
	назваКраїни?: (code: string) => string
): SearchEntry[] {
	/**
	 * Країна словом, а не кодом.
	 *
	 * У реєстрах країна лежить кодом (`UA`, `GE`), бо назва залежить від мови.
	 * Пошук без назви означав, що фестиваль у Болгарії чи театр у Грузії не
	 * знайти тим словом, яким їх називають, — а саме так їх і згадують. Тому
	 * накладка приносить перекладач, а код лишається в тексті теж: той, хто
	 * набрав «UA», має щось знайти.
	 */
	const країни = (коди?: readonly string[]) => {
		const список = коди ?? [];
		return назваКраїни ? [...список, ...список.map(назваКраїни)] : [...список];
	};
	const out: SearchEntry[] = [];

	for (const g of LINKED_GRADUATES) out.push(людина(g, ПІДПИС[g.kind ?? ''] ?? 'випуск'));

	for (const p of PLAYS) {
		out.push({
			id: `play:${p.id}`,
			title: p.title,
			href: `${playPath(p.id)}/`,
			kind: 'play',
			subtitle: [p.year, p.theatreGroup || p.theatreGroupAlt].filter(Boolean).join(' · ') || undefined,
			avatar: p.photos?.[0] ? staticAsset(p.photos[0]) : undefined,
			/* Автор і курс тут не прикраса: виставу шукають і за п'єсою, і за
			   курсом, який її грав. */
			text: [p.year, p.author, p.theatreGroup, p.theatreGroupAlt].filter(Boolean).join(' ')
		});
	}

	for (const g of GROUPS) {
		const роки = g.graduationYears?.length ? g.graduationYears.join(', ') : '';
		out.push({
			id: `group:${g.slug}`,
			title: g.name,
			href: `${groupProfilePath(g.slug)}/`,
			kind: 'group',
			subtitle: [g.abbr, роки].filter(Boolean).join(' · ') || undefined,
			avatar: g.photos?.[0] ? staticAsset(g.photos[0]) : undefined,
			text: [g.nameEn, g.abbr, ...(g.graduationYears ?? [])].filter(Boolean).join(' ')
		});
	}

	for (const f of FESTIVALS) {
		const роки = [...f.years].sort((a, b) => a - b).join(', ');
		out.push({
			id: `festival:${f.slug}`,
			title: роки ? `${f.name} (${роки})` : f.name,
			href: `${festivalPath(f.slug)}/`,
			kind: 'festival',
			subtitle: [роки, f.city].filter(Boolean).join(' · ') || undefined,
			text: [f.nameEn, роки, f.city, ...країни(f.countries)].filter(Boolean).join(' ')
		});
	}

	for (const i of INSTITUTIONS) {
		const full = i.fullName && i.fullName !== i.name ? i.fullName : undefined;
		out.push({
			id: `institution:${i.slug}`,
			title: i.name,
			href: `${institutionPath(i.slug)}/`,
			kind: 'institution',
			subtitle: i.city || full,
			text: [i.fullName, i.city, ...країни(i.countries)].filter(Boolean).join(' ')
		});
	}

	for (const t of THEATRES) {
		const full = t.fullName && t.fullName !== t.name ? t.fullName : undefined;
		out.push({
			id: `theatre:${t.slug}`,
			title: t.name,
			href: `${theatrePath(t.slug)}/`,
			kind: 'theatre',
			subtitle: t.city || full,
			/* Колишня назва теж у тексті: у шкільних архівах театр згаданий саме
			   нею, і шукати його будуть так само. */
			text: [t.fullName, ...(t.formerNames ?? []), t.city, ...країни(t.countries)]
				.filter(Boolean)
				.join(' ')
		});
	}

	/*
	 * Викладачі й працівники школи.
	 *
	 * Їх не було в пошуку взагалі — заміряно 2026-09-05: запит «Риськіна»
	 * (завідувачка театральним відділенням) давав нуль. Причина проста: реєстр
	 * майстрів живе в іншому розділі сайту, і коли пошук навчали галактиці, про
	 * нього не згадали.
	 *
	 * `isMasterListed` — те саме правило видимості, що й у переліку дорослих:
	 * рівні `linked` і `direct` у пошук не потрапляють.
	 */
	for (const m of MASTERS) {
		if (!isMasterListed(m)) continue;
		const предмети = m.subjects?.slice(0, 3).join(', ');
		out.push({
			id: `master:${m.slug}`,
			title: m.displayName || m.fullName || m.slug,
			href: `${masterProfilePath(m.slug)}/`,
			kind: 'master',
			subtitle: [m.roleTitle, предмети].filter(Boolean).join(' · ') || undefined,
			avatar: m.photo ? staticAsset(m.photo) : undefined,
			text: [m.fullName, m.displayNameEn, m.fullNameEn, m.roleTitle, ...(m.subjects ?? [])]
				.filter(Boolean)
				.join(' ')
		});
	}

	/*
	 * Запрошені фахівці та зіркові митці фестивалів.
	 *
	 * Живуть у `/projects/galaxy-graduates/masters/<slug>/`. Шукаються за
	 * іменем, містом, посадами, фестивалями та картками зіркових друзів.
	 */
	for (const e of EXPERTS) {
		if (e.hidden) continue;
		const titles = e.titles.map((t) => t.text);
		const fests = FESTIVALS.filter(
			(f) => f.expertIds?.includes(e.slug) || f.coachIds?.includes(e.slug) || f.guestIds?.includes(e.slug)
		).map((f) => f.name);
		const friend = FRIENDS.find((f) => f.expertSlug === e.slug);
		const friendText = friend ? [friend.role.uk, friend.role.en, 'зіркові друзі', 'друг школи'] : [];
		out.push({
			id: `expert:${e.slug}`,
			title: e.name,
			href: `${expertPath(e.slug)}/`,
			kind: 'expert',
			subtitle: [e.city, titles[0] || friend?.role.uk].filter(Boolean).join(' · ') || undefined,
			avatar: e.photo ? staticAsset(e.photo) : undefined,
			text: [e.nameEn, e.city, ...titles, ...fests, ...friendText].filter(Boolean).join(' ')
		});
	}

	/*
	 * Зіркові друзі школи без власної сторінки фахівця.
	 *
	 * Ведуть у загальний розділ карток `/projects/galaxy-graduates/friends/`.
	 */
	for (const f of FRIENDS) {
		if (f.expertSlug) continue;
		out.push({
			id: `friend:${f.slug}`,
			title: f.name,
			href: '/projects/galaxy-graduates/friends/',
			kind: 'friend',
			subtitle: f.role.uk,
			avatar: staticAsset(`${FRIENDS_DIR}/${f.slug}-480.webp`),
			text: [f.nameEn, f.role.uk, f.role.en, 'зіркові друзі', 'друг школи'].filter(Boolean).join(' ')
		});
	}


	/*
	 * Текст анкет — накладкою поверх готових записів.
	 *
	 * Саме тут пошук перестає бачити лише ШАПКИ реєстрів: у `text` людини
	 * дописуються її ролі, вистави, біографія й фестивалі, а в майстра — посада
	 * й предмети. Ключі покажчика зроблені такими самими, як `id` тут, тож
	 * зіставлення — це просто пошук у мапі, без жодної спільної логіки, яку
	 * можна розсинхронізувати.
	 */
	if (текстАнкет?.size) {
		for (const запис of out) {
			const додаток = текстАнкет.get(запис.id);
			if (додаток) запис.text = запис.text ? `${запис.text} · ${додаток}` : додаток;
		}
	}

	return out;
}
