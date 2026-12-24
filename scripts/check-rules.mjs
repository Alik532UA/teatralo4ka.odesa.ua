/**
 * Перевірка правил доступу Firestore над емулятором (CLOUD-DATABASE-v9, CDB-RULES-GATE).
 *
 * Запускати: `npm run check:rules` — скрипт сам піднімає емулятор.
 *
 * ## Навіщо це поверх наявного `src/firestore-rules.test.ts`
 *
 * Той інваріант СТАТИЧНИЙ: він звіряє allowlist полів у правилі зі Zod-схемою й
 * ловить рівно один (дуже тихий) клас — поле, додане в код і не додане в
 * правило. Він не виконує правил і тому не може сказати, чи адміністратор
 * справді може зберегти статтю і чи справді не може підвищити себе до
 * суперадміна.
 *
 * До цього скрипта правила в цьому проєкті були єдиною частиною, стан якої не
 * видно НІДЕ: ні в `src/`, ні у `build/`, ні в жодному гейті. Докблок
 * статичного інваріанта це й визнавав: «CI їх навіть не деплоїть — це ручний
 * крок». Аудит канону v8 (прохід 4) назвав це CRITICAL: три інші проєкти з
 * клієнтським доступом до бази гейт мають, цей — ні.
 *
 * ## Чому окремий скрипт, а не файл під vitest
 *
 * Файл під vitest, який вимагає живого емулятора, у звичайному прогоні або
 * падає, або тихо пропускається — тобто стає перевіркою, якої не запускає ніхто
 * (AI-AGENT-PITFALLS-v9 § 1.3). Тут навпаки: команда сама піднімає емулятор і
 * повертає код виходу.
 *
 * ## Чому `fetch`, а не firebase-admin
 *
 * `firebase-admin` ходить в ОБХІД правил — він перевіряв би не те. Тут
 * звичайний REST із токеном звичайного користувача: він проходить крізь правила
 * так само, як клієнтський SDK.
 *
 * ## Чому `:commit` із `setToServerValue`, а не простий `createDocument`
 *
 * Правило вимагає `request.resource.data.createdAt == request.time`. Літеральний
 * час, надісланий клієнтом, цю умову не задовольняє НІКОЛИ — і саме тому вона
 * там і стоїть. Клієнтський SDK ставить сюди сентинел `serverTimestamp()`, а в
 * REST це `FieldTransform.setToServerValue: REQUEST_TIME`, доступний лише в
 * `:commit`. Через `createDocument` перевірити цей клас неможливо в принципі:
 * позитивні випадки виглядали б забороненими, і гейт «ловив» би те, чого немає.
 *
 * ## Засівання даних
 *
 * Правила цього проєкту майже все виводять із документа `users/{uid}`
 * (`get()`-виклики в `belongsToProject`, `hasArticlePerm`, `canManageTarget`).
 * Створити перший такий документ клієнтським шляхом не можна за задумом — у
 * продакшні це робиться поза застосунком. Тому засів іде через документований
 * адмін-обхід емулятора (`Authorization: Bearer owner`), а САМІ ВИПАДКИ — уже
 * звичайними токенами. Засів не є предметом перевірки; предмет — те, що правила
 * роблять із запитами реальних користувачів.
 *
 * ## Зворотний експеримент усередині
 *
 * Половина очікувань — «застосунок мусить це вміти», половина — «сторонній не
 * мусить цього могти». Скрипт валить прогін, якщо один із наборів порожній:
 * перевірка лише з позитивних випадків зеленіє на правилі `allow read, write: if true`.
 *
 * ## Порти й найчастіша пастка прогону
 *
 * Порти в `firebase.json` навмисно не типові (8084 / 9096 / UI 4030): типові
 * 8080 і 9099 займе перший запущений проєкт, а другий або впаде, або
 * підключиться до бази сусіда й перевірить ЧУЖІ правила — зелений гейт на
 * правилах, яких він не читав. Реєстр портів усіх проєктів — у
 * `PROJECT-CONTEXT.md`.
 *
 * Після аварійного падіння емулятор лишає порт зайнятим, і наступний прогін
 * каже «Could not start Firestore Emulator, port taken». Знімати:
 * `netstat -ano | grep 8084` → `taskkill //PID <pid> //F`.
 */

const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8084';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9096';
const PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-teatralo4ka';

const BASE = `http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;
const COMMIT = `http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents:commit`;

/** Школа, у межах якої живуть усі випадки. Реальний `projectId` сайту. */
const SCHOOL = 'teatralo4ka';
/** Чужа школа — для перевірки межі «сторонній зі своїм доступом». */
const OTHER_SCHOOL = 'inshaskola';

// ---------------------------------------------------------------- автентифікація

async function signIn(label) {
	const res = await fetch(
		`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				email: `${label}@example.test`,
				password: 'emulator-only',
				returnSecureToken: true
			})
		}
	);
	if (!res.ok) throw new Error(`емулятор Auth не дав токен для ${label}: ${res.status}`);
	const body = await res.json();
	return { uid: body.localId, token: body.idToken, email: `${label}@example.test` };
}

/** Токен із підтвердженою поштою: прапорець ставить лише сам емулятор. */
async function signInVerified(label) {
	const base = `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1`;
	const { uid, email } = await signIn(label);
	const post = (url, body, headers = {}) =>
		fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', ...headers },
			body: JSON.stringify(body)
		});
	await post(`${base}/projects/${PROJECT}/accounts:update`, { localId: uid, emailVerified: true }, OWNER);
	const res = await post(`${base}/accounts:signInWithPassword?key=emulator`, {
		email,
		password: 'emulator-only',
		returnSecureToken: true
	});
	if (!res.ok) throw new Error(`емулятор Auth не підтвердив пошту ${label}: ${res.status}`);
	return { uid, email, token: (await res.json()).idToken };
}

const auth = (token) => (token ? { Authorization: `Bearer ${token}` } : {});
/** Документований адмін-обхід емулятора — лише для засіву. */
const OWNER = { Authorization: 'Bearer owner' };

// ------------------------------------------------------------ кодування значень

const value = (raw) => {
	if (raw === null || raw === undefined) return { nullValue: null };
	if (typeof raw === 'string') return { stringValue: raw };
	if (typeof raw === 'boolean') return { booleanValue: raw };
	if (typeof raw === 'number')
		return Number.isInteger(raw) ? { integerValue: String(raw) } : { doubleValue: raw };
	if (raw instanceof Date) return { timestampValue: raw.toISOString() };
	if (Array.isArray(raw)) return { arrayValue: { values: raw.map(value) } };
	return {
		mapValue: { fields: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, value(v)])) }
	};
};
const fields = (data) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, value(v)]));

// ------------------------------------------------------------------- операції

async function read(path, token) {
	return (await fetch(`${BASE}/${path}`, { headers: auth(token) })).status;
}

async function seed(path, data) {
	const res = await fetch(`${BASE}/${path.split('/').slice(0, -1).join('/')}?documentId=${path.split('/').pop()}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...OWNER },
		body: JSON.stringify({ fields: fields(data) })
	});
	if (res.status < 200 || res.status >= 300) {
		throw new Error(`засів ${path} не вдався: ${res.status} ${await res.text()}`);
	}
}

/**
 * Запис через `:commit`. `serverFields` отримують `REQUEST_TIME` — єдиний спосіб
 * задовольнити `== request.time` (див. докблок вище).
 *
 * @param {string} path документ без префікса `documents/`
 * @param {Record<string, unknown>} data поля-літерали
 * @param {string[]} serverFields поля, які має виставити сервер
 * @param {string | null} token токен користувача
 * @param {boolean | undefined} mustNotExist `currentDocument.exists = false` для create
 */
async function write(path, data, serverFields, token, mustNotExist) {
	const update = { name: `projects/${PROJECT}/databases/(default)/documents/${path}`, fields: fields(data) };
	const entry = {
		update,
		updateTransforms: serverFields.map((f) => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' }))
	};
	if (mustNotExist === true) entry.currentDocument = { exists: false };
	// `updateMask` не задаємо: без нього `update` замінює документ цілком, і
	// `request.resource.data` у правилі дорівнює саме тому, що ми надіслали.
	const res = await fetch(COMMIT, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...auth(token) },
		body: JSON.stringify({ writes: [entry] })
	});
	return res.status;
}

/** Два записи одним комітом: замінити перший документ і видалити другий. */
async function replaceAndRemove(path, data, removedPath, token) {
	const name = (p) => `projects/${PROJECT}/databases/(default)/documents/${p}`;
	const res = await fetch(COMMIT, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...auth(token) },
		body: JSON.stringify({
			writes: [{ update: { name: name(path), fields: fields(data) } }, { delete: name(removedPath) }]
		})
	});
	return res.status;
}

async function remove(path, token) {
	return (await fetch(`${BASE}/${path}`, { method: 'DELETE', headers: auth(token) })).status;
}

// --------------------------------------------------------------------- засів

const admin = await signIn('admin');
const adminNoContacts = await signIn('admin-nocontacts');
const assistantContacts = await signIn('assistant-contacts');
const outsider = await signIn('outsider');
const superadmin = await signIn('superadmin');

const FULL_PERMS = {
	canCreateArticles: true,
	canEditArticles: true,
	canDeleteArticles: true,
	canCreatePages: true,
	canEditPages: true,
	canDeletePages: true,
	canManageUsers: true,
	canManageSettings: true,
	canViewGraduateContacts: true
};

await seed(`users/${admin.uid}`, {
	email: admin.email,
	isSuperAdmin: false,
	projects: { [SCHOOL]: { role: 'admin', permissions: FULL_PERMS } },
	projectIds: [SCHOOL],
	lastModifiedProject: SCHOOL,
	createdAt: new Date('2026-01-01T00:00:00Z')
});

await seed(`users/${adminNoContacts.uid}`, {
	email: adminNoContacts.email,
	isSuperAdmin: false,
	projects: {
		[SCHOOL]: {
			role: 'admin',
			permissions: { ...FULL_PERMS, canViewGraduateContacts: false }
		}
	},
	projectIds: [SCHOOL],
	lastModifiedProject: SCHOOL,
	createdAt: new Date('2026-01-01T00:00:00Z')
});

await seed(`users/${assistantContacts.uid}`, {
	email: assistantContacts.email,
	isSuperAdmin: false,
	projects: {
		[SCHOOL]: {
			role: 'assistant',
			permissions: {
				canCreateArticles: false,
				canEditArticles: false,
				canDeleteArticles: false,
				canCreatePages: false,
				canEditPages: false,
				canDeletePages: false,
				canManageUsers: false,
				canManageSettings: false,
				canViewGraduateContacts: true
			}
		}
	},
	projectIds: [SCHOOL],
	lastModifiedProject: SCHOOL,
	createdAt: new Date('2026-01-01T00:00:00Z')
});

await seed(`users/${outsider.uid}`, {
	email: outsider.email,
	isSuperAdmin: false,
	projects: { [OTHER_SCHOOL]: { role: 'admin', permissions: FULL_PERMS } },
	projectIds: [OTHER_SCHOOL],
	lastModifiedProject: OTHER_SCHOOL,
	createdAt: new Date('2026-01-01T00:00:00Z')
});

await seed(`users/${superadmin.uid}`, {
	email: superadmin.email,
	isSuperAdmin: true,
	projects: {},
	projectIds: [],
	lastModifiedProject: SCHOOL,
	createdAt: new Date('2026-01-01T00:00:00Z')
});

const access = (role, permissions) => ({
	isSuperAdmin: false,
	projects: { [SCHOOL]: { role, permissions } },
	projectIds: [SCHOOL],
	lastModifiedProject: SCHOOL,
	createdAt: new Date('2026-01-01T00:00:00Z')
});

/* Модератор керує помічниками, але сам не бачить контактів і налаштувань. */
const moderator = await signIn('moderator');
const OWN_PERMS = { canCreateArticles: true, canEditArticles: true, canManageUsers: true };
await seed(`users/${moderator.uid}`, { email: moderator.email, ...access('moderator', OWN_PERMS) });
await seed('users/helper', { email: 'helper@example.test', ...access('assistant', { canViewGraduateContacts: true }) });

const newHelper = (email, permissions) => [
	`users/${email}`,
	{ email, _createdByUid: moderator.uid, ...access('assistant', permissions), createdAt: undefined },
	['createdAt'],
	moderator.token,
	true
];

/* Доступ відкликали (профіль без проєктів), а потім надали знову за поштою. */
const GRANTED_AT = new Date('2026-06-01T00:00:00Z');
async function revoked(label, grant) {
	const who = await signInVerified(label);
	await seed(`users/${who.uid}`, {
		email: who.email,
		...access('assistant', {}),
		projects: {},
		projectIds: []
	});
	await seed(`users/${who.email}`, { email: who.email, ...access('assistant', OWN_PERMS), ...grant });
	return who;
}
const returned = await revoked('returned', { createdAt: GRANTED_AT });
const greedy = await revoked('greedy', { createdAt: GRANTED_AT });
const stale = await revoked('stale', {});
const invited = await signInVerified('invited');
await seed(`users/${invited.email}`, { email: invited.email, ...access('assistant', OWN_PERMS) });
const claim = (who, permissions, createdAt) => ({
	email: who.email,
	...access('assistant', permissions),
	createdAt
});

/** Мінімальна валідна стаття у формі, яку пише сама адмінка. */
const article = (over = {}) => ({
	title: 'Проба',
	content: 'Текст',
	category: 'news',
	lang: 'uk',
	author: 'Гейт',
	isPublished: true,
	...over
});

await seed(`projects/${SCHOOL}/articles/published`, {
	...article(),
	createdAt: new Date('2026-01-01T00:00:00Z'),
	updatedAt: new Date('2026-01-01T00:00:00Z')
});
await seed(`projects/${SCHOOL}/articles/draft`, {
	...article({ isPublished: false, title: 'Чернетка' }),
	createdAt: new Date('2026-01-01T00:00:00Z'),
	updatedAt: new Date('2026-01-01T00:00:00Z')
});
await seed(`projects/${SCHOOL}/settings/home`, { updatedAt: new Date('2026-01-01T00:00:00Z') });
await seed(`projects/${SCHOOL}/settings/secretpanel`, { updatedAt: new Date('2026-01-01T00:00:00Z') });
await seed(`projects/${SCHOOL}/settings/newsOverrides`, { hidden: [], replacedBy: {}, updatedAt: new Date('2026-01-01T00:00:00Z') });

const submission = (over = {}) => ({
	variant: 'graduate',
	status: 'new',
	mode: 'step',
	name: 'Тест Випускник',
	departments: ['theatre'],
	...over
});

/**
 * Анкета з УСІМА полями й списками на максимумі. Правила мають стелю в 1000
 * обчислень на запис, і перевищення виглядає як «немає дозволу»: перевірки з
 * порожньою анкетою цього не бачили зовсім.
 */
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const url = (i) => `https://example.com/${i}.jpg`;
const fullSubmission = (over = {}) =>
	submission({
		rawText: 'текст',
		existingGraduateId: 'sub-full',
		graduationYear: 2025,
		enrollmentYear: 2018,
		nickname: 'full_test',
		contact: '+380930000000',
		facebook: url('fb'),
		instagram: url('ig'),
		youtube: url('yt'),
		photoUrl: url('photo'),
		extraPhotoUrl: url('extra'),
		avatarViaMessenger: true,
		playsRaw: 'ще вистава',
		bio: 'про себе',
		extra: 'додатково',
		applicantNote: 'примітка',
		consentSelf: true,
		consentParents: true,
		departments: ['theatre', 'art', 'music', 'vocal'],
		extraSocials: many(10, (i) => JSON.stringify({ network: `n${i}`, url: url(i) })),
		existingAvatarActions: many(12, (i) => JSON.stringify({ url: url(i), label: 'А', isPrimary: i === 0, action: 'keep' })),
		extraAvatars: many(8, url),
		galleryPhotos: many(64, url),
		plays: many(40, (i) => JSON.stringify({ year: 2020, playId: `p${i}`, title: `Вистава ${i}`, role: 'Роль' })),
		groups: many(20, (i) => `Група ${i}`),
		masters: many(15, (i) => JSON.stringify({ id: `m${i}`, name: `Майстер ${i}` })),
		teachers: many(30, (i) => JSON.stringify({ id: `t${i}`, name: `Викладач ${i}`, subject: 'Мова' })),
		...over
	});

/** Списки мап, де кожне поле на межі `schemas/submissions.ts`. */
const x = (n) => 'x'.repeat(n);
const LARGEST_LISTS = {
	extraSocials: many(10, () => JSON.stringify({ network: x(60), url: x(500) })),
	existingAvatarActions: many(12, () => JSON.stringify({ url: x(500), label: x(120), isPrimary: false, action: 'replace', replacementUrl: x(500) })),
	plays: many(40, () => JSON.stringify({ year: 2020, playId: x(120), title: x(240), role: x(240) })),
	masters: many(15, () => JSON.stringify({ id: x(100), name: x(160) })),
	teachers: many(30, () => JSON.stringify({ id: x(100), name: x(160), subject: x(160) }))
};

await seed(`projects/${SCHOOL}/submissions/sub-existing`, {
	...submission(),
	createdAt: new Date('2026-01-01T00:00:00Z')
});

const gradContact = (over = {}) => ({
	graduateId: 'alik-zapolnov',
	name: 'Алік Запольнов',
	phones: ['+380930000000'],
	telegrams: ['alik532'],
	source: 'manual',
	...over
});

await seed(`projects/${SCHOOL}/graduateContacts/alik-zapolnov`, {
	...gradContact(),
	updatedAt: new Date('2026-01-01T00:00:00Z')
});

// ------------------------------------------------------------------- випадки

const TIMES = ['createdAt', 'updatedAt'];

const CASES = [
	// --- застосунок мусить це вміти ---
	{
		name: 'гість читає опубліковану статтю',
		allowed: true,
		run: () => read(`projects/${SCHOOL}/articles/published`, null)
	},
	{
		name: 'гість читає публічні налаштування (home)',
		allowed: true,
		run: () => read(`projects/${SCHOOL}/settings/home`, null)
	},
	{
		/*
		 * Перелік новин читає цей документ на КОЖНІЙ сторінці, і читає без входу:
		 * приховану з адмінки новину з коду треба прибрати й для гостя. Тобто id
		 * мусить бути у whitelist `isValidSettingId`, інакше сайт мовчки показує
		 * приховане.
		 */
		name: 'гість читає перевизначення новин (newsOverrides)',
		allowed: true,
		run: () => read(`projects/${SCHOOL}/settings/newsOverrides`, null)
	},
	{
		name: 'адмін школи читає чернетку',
		allowed: true,
		run: () => read(`projects/${SCHOOL}/articles/draft`, admin.token)
	},
	{
		name: 'адмін школи створює статтю (час — від сервера)',
		allowed: true,
		run: () => write(`projects/${SCHOOL}/articles/new-1`, article(), TIMES, admin.token, true)
	},
	{
		name: 'адмін школи редагує статтю (createdAt збережено)',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/articles/published`,
				{ ...article({ title: 'Оновлено' }), createdAt: new Date('2026-01-01T00:00:00Z') },
				['updatedAt'],
				admin.token
			)
	},
	{
		name: 'адмін школи створює сторінку (type=page)',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/articles/page-1`,
				article({ type: 'page', slug: 'pro_shkolu' }),
				TIMES,
				admin.token,
				true
			)
	},
	{
		name: 'адмін школи зберігає налаштування зі whitelist',
		allowed: true,
		run: () => write(`projects/${SCHOOL}/settings/header`, {}, ['updatedAt'], admin.token)
	},
	{
		/*
		 * Саме цей запис і впав у проді 6 вересня 2026: правила з `newsOverrides`
		 * лежали в репозиторії, але не були розгорнуті, і адмінка на «приховати»
		 * віддала «Missing or insufficient permissions». Перевірка тут не ловить
		 * забутий деплой — вона стереже, щоб рядок whitelist не зник із файлу.
		 */
		name: 'адмін зберігає перевизначення новин (newsOverrides)',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/settings/newsOverrides`,
				{ hidden: ['30th-season-opened-2026'], replacedBy: {} },
				['updatedAt'],
				admin.token
			)
	},
	{
		name: 'адмін читає свій документ користувача',
		allowed: true,
		run: () => read(`users/${admin.uid}`, admin.token)
	},
	{
		name: 'суперадмін читає документ чужого користувача',
		allowed: true,
		run: () => read(`users/${admin.uid}`, superadmin.token)
	},
	{
		name: 'адмін школи видаляє свою статтю',
		allowed: true,
		run: () => remove(`projects/${SCHOOL}/articles/new-1`, admin.token)
	},
	{
		name: 'гість надсилає валідну анкету (status=new, час — від сервера)',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/sub-guest`,
				submission({ applicantNote: 'Перевірте, будь ласка, посилання' }),
				['createdAt'],
				null,
				true
			)
	},
	{
		name: 'адмін школи читає подану анкету',
		allowed: true,
		run: () => read(`projects/${SCHOOL}/submissions/sub-existing`, admin.token)
	},
	{
		name: 'адмін школи змінює статус і нотатку анкети',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/sub-existing`,
				{
					...submission(),
					status: 'approved',
					moderatorNote: 'Перевірено',
					createdAt: new Date('2026-01-01T00:00:00Z')
				},
				['updatedAt'],
				admin.token
			)
	},
	{
		name: 'адмін школи видаляє анкету',
		allowed: true,
		run: () => remove(`projects/${SCHOOL}/submissions/sub-existing`, admin.token)
	},

	// --- сторонній не мусить цього могти ---
	{
		name: 'гість читає ЧЕРНЕТКУ',
		allowed: false,
		run: () => read(`projects/${SCHOOL}/articles/draft`, null)
	},
	{
		name: 'гість читає налаштування ПОЗА whitelist',
		allowed: false,
		run: () => read(`projects/${SCHOOL}/settings/secretpanel`, null)
	},
	{
		name: 'гість створює статтю',
		allowed: false,
		run: () => write(`projects/${SCHOOL}/articles/guest`, article(), TIMES, null, true)
	},
	{
		name: 'адмін ЧУЖОЇ школи читає чернетку',
		allowed: false,
		run: () => read(`projects/${SCHOOL}/articles/draft`, outsider.token)
	},
	{
		name: 'адмін ЧУЖОЇ школи створює статтю тут',
		allowed: false,
		run: () => write(`projects/${SCHOOL}/articles/foreign`, article(), TIMES, outsider.token, true)
	},
	{
		// Головний клас, який знімає `setToServerValue`: літеральний час не
		// дорівнює `request.time`, і саме тому правило його не пускає.
		name: 'адмін підробляє createdAt літеральним часом',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/articles/faketime`,
				{ ...article(), createdAt: new Date('2000-01-01T00:00:00Z') },
				['updatedAt'],
				admin.token,
				true
			)
	},
	{
		name: 'адмін створює статтю з НЕВІДОМИМ полем',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/articles/extra`,
				article({ pwned: 'так' }),
				TIMES,
				admin.token,
				true
			)
	},
	{
		// Рівно той клас, який ловить статичний `src/firestore-rules.test.ts`, —
		// тут він перевірений виконанням, а не звіркою текстів.
		name: 'адмін створює статтю з невідомим ключем ПЕРЕКЛАДУ',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/articles/badtranslation`,
				article({ translations: { uk: { title: 'Так', pwned: 'ні' } } }),
				TIMES,
				admin.token,
				true
			)
	},
	{
		name: 'адмін створює статтю з заголовком понад 150 символів',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/articles/longtitle`,
				article({ title: 'я'.repeat(151) }),
				TIMES,
				admin.token,
				true
			)
	},
	{
		name: 'адмін створює статтю з мовою поза переліком',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/articles/badlang`,
				article({ lang: 'de' }),
				TIMES,
				admin.token,
				true
			)
	},
	{
		name: 'адмін перекласифіковує статтю в сторінку',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/articles/published`,
				{
					...article({ type: 'page', slug: 'pidmina' }),
					createdAt: new Date('2026-01-01T00:00:00Z')
				},
				['updatedAt'],
				admin.token
			)
	},
	{
		name: 'адмін зберігає головну повним набором полів',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/settings/home`,
				{
					blocks: [{ id: 'hero', visible: true, order: 0 }],
					mobileBlocks: [],
					newsWidget: { autoplay: true },
					mobileNewsWidget: {},
					projectsWidget: {},
					mobileProjectsWidget: {},
					galleryWidget: {},
					mobileGalleryWidget: {}
				},
				['updatedAt'],
				admin.token
			)
	},
	{
		name: 'адмін зберігає сповіщення про новини (hotNews)',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/settings/hotNews`,
				{ enabled: true, displayMode: 'queue', position: 'bottomRight', durationMs: 30000, delayMs: 1500, items: [] },
				['updatedAt'],
				admin.token
			)
	},
	{
		name: 'сусідня школа зберігає налаштування своєї форми',
		allowed: true,
		run: () => write(`projects/${OTHER_SCHOOL}/settings/home`, { hero: 'своє' }, ['updatedAt'], outsider.token)
	},
	{
		name: 'адмін пише в налаштування НЕВІДОМИЙ ключ',
		allowed: false,
		run: () => write(`projects/${SCHOOL}/settings/home`, { blocks: [], junk: 'x' }, ['updatedAt'], admin.token)
	},
	{
		name: 'адмін пише в налаштування поле ЧУЖОГО типу',
		allowed: false,
		run: () => write(`projects/${SCHOOL}/settings/header`, { headerBar: 'рядок' }, ['updatedAt'], admin.token)
	},
	{
		name: 'адмін пише налаштування з id ПОЗА whitelist',
		allowed: false,
		run: () => write(`projects/${SCHOOL}/settings/secretpanel`, {}, ['updatedAt'], admin.token)
	},
	{
		// Названий канонічний негативний випадок (CDB-FIELD-SCOPED-UPDATE):
		// «учасник підвищує себе до господаря».
		name: 'адмін ПІДВИЩУЄ СЕБЕ до суперадміна',
		allowed: false,
		run: () =>
			write(
				`users/${admin.uid}`,
				{
					email: admin.email,
					isSuperAdmin: true,
					projects: { [SCHOOL]: { role: 'admin', permissions: FULL_PERMS } },
					projectIds: [SCHOOL],
					lastModifiedProject: SCHOOL,
					createdAt: new Date('2026-01-01T00:00:00Z')
				},
				[],
				admin.token
			)
	},
	{
		name: 'адмін дописує собі ЧУЖУ школу',
		allowed: false,
		run: () =>
			write(
				`users/${admin.uid}`,
				{
					email: admin.email,
					isSuperAdmin: false,
					projects: {
						[SCHOOL]: { role: 'admin', permissions: FULL_PERMS },
						[OTHER_SCHOOL]: { role: 'admin', permissions: FULL_PERMS }
					},
					projectIds: [SCHOOL, OTHER_SCHOOL],
					lastModifiedProject: OTHER_SCHOOL,
					createdAt: new Date('2026-01-01T00:00:00Z')
				},
				[],
				admin.token
			)
	},
	{
		name: 'модератор створює помічника зі СВОЇМИ правами',
		allowed: true,
		run: () => write(...newHelper('own@example.test', { canEditArticles: true, canManageSettings: false }))
	},
	{
		name: 'модератор створює помічника з доступом до контактів, якого сам не має',
		allowed: false,
		run: () => write(...newHelper('contacts@example.test', { canViewGraduateContacts: true }))
	},
	{
		name: 'модератор видає сторінки старим іменем права',
		allowed: false,
		run: () => write(...newHelper('legacy@example.test', { canDelete: true }))
	},
	{
		name: 'модератор додає помічникові право на налаштування, якого сам не має',
		allowed: false,
		run: () =>
			write(
				'users/helper',
				{ email: 'helper@example.test', ...access('assistant', { canViewGraduateContacts: true, canManageSettings: true }) },
				[],
				moderator.token
			)
	},
	{
		name: 'модератор змінює помічника, не чіпаючи прав, які той уже має від адміна',
		allowed: true,
		run: () =>
			write(
				'users/helper',
				{ email: 'helper@example.test', ...access('assistant', { canViewGraduateContacts: true, canEditArticles: true }) },
				[],
				moderator.token
			)
	},
	{
		name: 'запрошений читає документ за своєю поштою',
		allowed: true,
		run: () => read(`users/${invited.email}`, invited.token)
	},
	{
		name: 'людина читає запрошення, надіслане іншому',
		allowed: false,
		run: () => read(`users/${returned.email}`, invited.token)
	},
	{
		name: 'повторно наданий доступ переноситься у профіль, а запрошення зникає',
		allowed: true,
		run: () =>
			replaceAndRemove(
				`users/${returned.uid}`,
				claim(returned, OWN_PERMS, GRANTED_AT),
				`users/${returned.email}`,
				returned.token
			)
	},
	{
		name: 'людина бере собі більше, ніж їй надали',
		allowed: false,
		run: () =>
			replaceAndRemove(
				`users/${greedy.uid}`,
				claim(greedy, FULL_PERMS, GRANTED_AT),
				`users/${greedy.email}`,
				greedy.token
			)
	},
	{
		name: 'доступ переноситься, а запрошення лишається на потім',
		allowed: false,
		run: () => write(`users/${greedy.uid}`, claim(greedy, OWN_PERMS, GRANTED_AT), [], greedy.token)
	},
	{
		name: 'давнє запрошення повертає відкликаний доступ',
		allowed: false,
		run: () =>
			replaceAndRemove(
				`users/${stale.uid}`,
				claim(stale, OWN_PERMS, new Date('2026-01-01T00:00:00Z')),
				`users/${stale.email}`,
				stale.token
			)
	},
	{
		name: 'гість подає найбільшу чесну анкету',
		allowed: true,
		run: () =>
			write(`projects/${SCHOOL}/submissions/largest`, fullSubmission(LARGEST_LISTS), ['createdAt'], null, true)
	},
	...Object.keys(LARGEST_LISTS).map((key) => ({
		name: `гість подає анкету з одним величезним елементом у ${key}`,
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/huge-${key}`,
				submission({ [key]: [x(50_000)] }),
				['createdAt'],
				null,
				true
			)
	})),
	{
		name: 'гість подає список мапами — вагу такого правило не бачить',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/maps`,
				submission({ plays: [{ title: x(50_000) }] }),
				['createdAt'],
				null,
				true
			)
	},
	{
		name: 'сторонній читає документ адміна',
		allowed: false,
		run: () => read(`users/${admin.uid}`, outsider.token)
	},
	{
		name: 'неавторизований читає документ користувача',
		allowed: false,
		run: () => read(`users/${admin.uid}`, null)
	},
	{
		name: 'адмін читає документ школи як колекцію (list)',
		allowed: false,
		run: () => read('projects?pageSize=5', null)
	},
	{
		// Catch-all `allow read, write: if false` — і саме тому нова колекція
		// вимагає правила, а не просто коду.
		name: 'довільна нова колекція (catch-all)',
		allowed: false,
		run: () => write('hackers/pwn', { any: 1 }, [], admin.token, true)
	},
	{
		name: 'довільна нова підколекція школи',
		allowed: false,
		run: () => write(`projects/${SCHOOL}/backdoor/x`, { any: 1 }, [], admin.token, true)
	},
	{
		name: 'гість читає подані анкети',
		allowed: false,
		run: () => read(`projects/${SCHOOL}/submissions/sub-guest`, null)
	},
	{
		name: 'гість надсилає анкету зі статусом approved',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/sub-bad-status`,
				submission({ status: 'approved' }),
				['createdAt'],
				null,
				true
			)
	},
	{
		name: 'гість надсилає анкету з невідомим полем',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/sub-extra-field`,
				submission({ pwned: 'так' }),
				['createdAt'],
				null,
				true
			)
	},
	{
		name: 'гість надсилає анкету з невалідним відділенням',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/sub-bad-dept`,
				submission({ departments: ['dance'] }),
				['createdAt'],
				null,
				true
			)
	},
	{
		name: 'гість надсилає анкету учня з обома згодами',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/sub-student`,
				submission({ variant: 'student', consentSelf: true, consentParents: true }),
				['createdAt'],
				null,
				true
			)
	},
	{
		name: 'гість надсилає анкету учня БЕЗ згоди батьків',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/sub-student-no-parents`,
				submission({ variant: 'student', consentSelf: true }),
				['createdAt'],
				null,
				true
			)
	},
	{
		name: 'гість надсилає надто довгу примітку для модератора',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/sub-long-note`,
				submission({ applicantNote: 'а'.repeat(2001) }),
				['createdAt'],
				null,
				true
			)
	},
	{
		name: 'гість надсилає анкету в ЧУЖУ школу',
		allowed: false,
		run: () =>
			write(`projects/${OTHER_SCHOOL}/submissions/sub-other`, submission(), ['createdAt'], null, true)
	},
	{
		name: 'адмін ЧУЖОЇ школи читає анкету',
		allowed: false,
		run: () => read(`projects/${SCHOOL}/submissions/sub-guest`, outsider.token)
	},
	{
		name: 'адмін школи змінює імʼя поданої анкети (замість лише статусу)',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/submissions/sub-guest`,
				{
					...submission({ name: 'Підміна імені' }),
					status: 'approved',
					createdAt: new Date('2026-01-01T00:00:00Z')
				},
				['updatedAt'],
				admin.token
			)
	},
	{
		name: 'суперадмін читає приватний контакт випускника',
		allowed: true,
		run: () => read(`projects/${SCHOOL}/graduateContacts/alik-zapolnov`, superadmin.token)
	},
	{
		name: 'адмін із правом canViewGraduateContacts читає контакт',
		allowed: true,
		run: () => read(`projects/${SCHOOL}/graduateContacts/alik-zapolnov`, admin.token)
	},
	{
		name: 'помічник із правом canViewGraduateContacts читає й зберігає контакт із hiddenTelegramPhones',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/graduateContacts/new-contact`,
				gradContact({
					graduateId: 'new-contact',
					name: 'Новий Випускник',
					hiddenTelegramPhones: ['+380930000000']
				}),
				['updatedAt'],
				assistantContacts.token,
				true
			)
	},
	{
		name: 'гість НЕ може читати приватний контакт випускника',
		allowed: false,
		run: () => read(`projects/${SCHOOL}/graduateContacts/alik-zapolnov`, null)
	},
	{
		name: 'адмін школи БЕЗ права canViewGraduateContacts НЕ читає контакт',
		allowed: false,
		run: () => read(`projects/${SCHOOL}/graduateContacts/alik-zapolnov`, adminNoContacts.token)
	},
	{
		name: 'адмін ЧУЖОЇ школи НЕ читає контакт',
		allowed: false,
		run: () => read(`projects/${SCHOOL}/graduateContacts/alik-zapolnov`, outsider.token)
	},
	{
		name: 'неприпустиме поле в приватному контакті відхиляється',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/graduateContacts/bad-field`,
				gradContact({ unknownKey: 'oops' }),
				['updatedAt'],
				admin.token,
				true
			)
	},
	{
		name: 'занадто довгий hiddenTelegramPhones у контакті відхиляється',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/graduateContacts/too-many-hidden-tg`,
				gradContact({ hiddenTelegramPhones: Array.from({ length: 11 }, (_, i) => `+3809300000${i}`) }),
				['updatedAt'],
				admin.token,
				true
			)
	},
	{
		name: 'гість надсилає ПОВНІСТЮ заповнену анкету випускника',
		allowed: true,
		run: () =>
			write(`projects/${SCHOOL}/submissions/sub-full-graduate`, fullSubmission(), ['createdAt'], null, true)
	},
	{
		name: 'гість надсилає ПОВНІСТЮ заповнену анкету учня',
		allowed: true,
		run: () =>
			write(`projects/${SCHOOL}/submissions/sub-full-student`, fullSubmission({ variant: 'student' }), ['createdAt'], null, true)
	},
	{
		name: 'гість надсилає звичайну анкету учня з виставами й викладачами',
		allowed: true,
		run: () =>
			write(`projects/${SCHOOL}/submissions/sub-typical`, submission({ variant: 'student', consentSelf: true, consentParents: true, contact: '+380930000000', bio: 'про себе', plays: many(3, (i) => JSON.stringify({ title: `Вистава ${i}` })), teachers: many(4, (i) => JSON.stringify({ name: `Викладач ${i}` })) }), ['createdAt'], null, true)
	},
	{
		name: 'гість надсилає понад 64 фото в галереї',
		allowed: false,
		run: () =>
			write(`projects/${SCHOOL}/submissions/sub-gallery-count`, submission({ galleryPhotos: many(65, url) }), ['createdAt'], null, true)
	},
	{
		name: 'гість надсилає надто довгі посилання в галереї',
		allowed: false,
		run: () =>
			write(`projects/${SCHOOL}/submissions/sub-gallery-long`, submission({ galleryPhotos: ['x'.repeat(32001)] }), ['createdAt'], null, true)
	},
	{
		name: 'гість надсилає понад 40 вистав',
		allowed: false,
		run: () =>
			write(`projects/${SCHOOL}/submissions/sub-plays-count`, submission({ plays: many(41, (i) => JSON.stringify({ title: `Вистава ${i}` })) }), ['createdAt'], null, true)
	},
	{
		name: 'гість надсилає понад 30 викладачів',
		allowed: false,
		run: () =>
			write(`projects/${SCHOOL}/submissions/sub-teachers-count`, submission({ teachers: many(31, (i) => JSON.stringify({ name: `Викладач ${i}` })) }), ['createdAt'], null, true)
	},
	{
		name: 'адмін НЕ може підмінити updatedByUid або updatedByEmail у приватному контакті',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/graduateContacts/spoof-audit`,
				gradContact({ updatedByUid: outsider.uid, updatedByEmail: outsider.email }),
				['updatedAt'],
				admin.token,
				true
			)
	},
	{
		name: 'адмін із правом зберігає контакт зі своїми updatedByUid та updatedByEmail',
		allowed: true,
		run: () =>
			write(
				`projects/${SCHOOL}/graduateContacts/valid-audit`,
				gradContact({
					graduateId: 'valid-audit',
					updatedByUid: admin.uid,
					updatedByEmail: admin.email,
					phones: ['+380930000000', '+380670000001']
				}),
				['updatedAt'],
				admin.token,
				true
			)
	},
	{
		name: 'невалідний другий телефон у приватному контакті відхиляється',
		allowed: false,
		run: () =>
			write(
				`projects/${SCHOOL}/graduateContacts/bad-second-phone`,
				gradContact({ phones: ['+380930000000', 'x'.repeat(31)] }),
				['updatedAt'],
				admin.token,
				true
			)
	}
];

// -------------------------------------------------------------------- прогін

const problems = [];
let positives = 0;

for (const { name, allowed, run } of CASES) {
	if (allowed) positives++;
	const status = await run();
	const ok = status >= 200 && status < 300;
	const verdict = ok ? 'ДОЗВОЛЕНО' : `ЗАБОРОНЕНО(${status})`;
	console.log(`  ${ok === allowed ? '✓' : '✗'} ${verdict.padEnd(18)} ${name}`);
	if (ok !== allowed) {
		problems.push(
			`${name}: очікувалося ${allowed ? 'дозволено' : 'заборонено'}, отримано ${verdict}`
		);
	}
}

const negatives = CASES.length - positives;
if (positives === 0 || negatives === 0) {
	console.error(
		'\nПеревірка вироджена: потрібні і позитивні, і негативні випадки. ' +
			'Лише позитивні зеленіли б і на правилі `allow read, write: if true`.'
	);
	process.exit(1);
}

if (problems.length) {
	console.error(`\nПравила доступу не відповідають очікуванням (${problems.length}):`);
	for (const problem of problems) console.error(`  - ${problem}`);
	process.exit(1);
}

console.log(
	`\nПравила доступу: ${CASES.length} перевірок (${positives} дозволено, ${negatives} заборонено), розбіжностей немає.`
);
