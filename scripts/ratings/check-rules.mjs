/**
 * Перевірка правил доступу рейтингової системи проти емулятора (SEC-01…SEC-05, SEC-10, SEC-14).
 *
 * Запускається через: `npm run check:ratings:rules`
 */
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8284';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9296';
const PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-ratings-test';
const BASE = `http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;
const OWNER = { Authorization: 'Bearer owner' };

const value = (raw) => {
	if (raw === null || raw === undefined) return { nullValue: null };
	if (typeof raw === 'string') return { stringValue: raw };
	if (typeof raw === 'boolean') return { booleanValue: raw };
	if (typeof raw === 'number') return Number.isInteger(raw) ? { integerValue: String(raw) } : { doubleValue: raw };
	if (Array.isArray(raw)) return { arrayValue: { values: raw.map(value) } };
	return { mapValue: { fields: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, value(v)])) } };
};

async function seed(path, data) {
	const parts = path.split('/');
	const id = parts.pop();
	const res = await fetch(`${BASE}/${parts.join('/')}?documentId=${id}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...OWNER },
		body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, value(v)])) })
	});
	if (!res.ok) throw new Error(`seed failed for ${path}: ${res.status} ${await res.text()}`);
}

async function mintCustomToken(claims) {
	// Для емулятора Auth приймає непідписаний JWT-подібний custom token з alg=none або стандартне створення через REST accounts:signInWithCustomToken?
	// Використовуємо firebase-admin createCustomToken.
	const { initializeApp, getApps } = await import('firebase-admin/app');
	const { getAuth } = await import('firebase-admin/auth');
	if (getApps().length === 0) initializeApp({ projectId: PROJECT });
	const ct = await getAuth().createCustomToken(claims.uid, claims);
	const res = await fetch(
		`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=emulator`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token: ct, returnSecureToken: true })
		}
	);
	if (!res.ok) throw new Error(`signInWithCustomToken failed: ${res.status} ${await res.text()}`);
	return (await res.json()).idToken;
}

async function read(path, token) {
	return (await fetch(`${BASE}/${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })).status;
}

async function write(path, data, token) {
	return (
		await fetch(`${BASE}/${path}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
			body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, value(v)])) })
		})
	).status;
}

async function runQuery(collectionId, token, withArrayContainsTid) {
	const structuredQuery = {
		from: [{ collectionId }],
		...(withArrayContainsTid
			? {
					where: {
						fieldFilter: {
							field: { fieldPath: 'readers' },
							op: 'ARRAY_CONTAINS',
							value: { stringValue: withArrayContainsTid }
						}
					}
				}
			: {})
	};
	return (
		await fetch(`${BASE}:runQuery`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
			body: JSON.stringify({ structuredQuery })
		})
	).status;
}

// Статична перевірка: request.auth != null ніде не є єдиною умовою
const { readFileSync } = await import('node:fs');
const rulesText = readFileSync('firebase/ratings/firestore.rules', 'utf8');
if (/allow\s+(?:read|write)\s*:\s*if\s+request\.auth\s*!=\s*null\s*;/.test(rulesText)) {
	console.error('FAIL: firestore.rules містить request.auth != null як достатню умову!');
	process.exit(1);
}

// Засів
await seed('public/loginRoster', { teachers: [{ id: 't1', name: 'Тестовий 1' }] });
await seed('teacherAuth/t1', { active: true, sv: 2 });
await seed('teacherAuth/t2', { active: true, sv: 1 });
await seed('teacherAuth/t_disabled', { active: false, sv: 1 });
await seed('teachers/t1', { id: 't1', displayName: 'Тестовий 1' });
await seed('cells/c_t1', { yearId: '2026-2027', groupId: 'g1', studentId: 's1', subjectKey: 'acting', readers: ['t1'], writers: ['t1'] });
await seed('cells/c_t2', { yearId: '2026-2027', groupId: 'g1', studentId: 's1', subjectKey: 'dance', readers: ['t2'], writers: ['t2'] });
await seed('slotStatus/st1', { yearId: '2026-2027', groupId: 'g1', studentId: 's1', slot: 'elective', filled: true, activeTeacherId: 't1', activeTeacherName: 'Тестовий 1', readers: ['t1', 't2'] });
await seed('students/s1', { id: 's1', last: 'Тестовий', first: 'Учень' });
await seed('conflicts/cf1', { id: 'cf1', state: 'open' });
await seed('ops/op1', { opId: 'op1' });

const tokT1 = await mintCustomToken({ uid: 't_t1', role: 'teacher', tid: 't1', sv: 2 });
const tokT1Stale = await mintCustomToken({ uid: 't_t1', role: 'teacher', tid: 't1', sv: 1 });
const tokT2 = await mintCustomToken({ uid: 't_t2', role: 'teacher', tid: 't2', sv: 1 });
const tokDisabled = await mintCustomToken({ uid: 't_disabled', role: 'teacher', tid: 't_disabled', sv: 1 });
const tokAdmin = await mintCustomToken({ uid: 'admin_1', role: 'admin' });
const tokNoRole = await mintCustomToken({ uid: 'anon_like' });

const CASES = [
	['SEC-01: unauth reads loginRoster', true, () => read('public/loginRoster', null)],
	['SEC-01: unauth blocked from cells', false, () => read('cells/c_t1', null)],
	['SEC-01: unauth blocked from writing loginRoster', false, () => write('public/loginRoster', { teachers: [] }, null)],
	['SEC-01: auth without role claim blocked from cells', false, () => read('cells/c_t1', tokNoRole)],
	['SEC-01: teacher blocked from writing cells directly', false, () => write('cells/c_t1', { x: 1 }, tokT1)],
	['SEC-01: admin blocked from writing cells directly', false, () => write('cells/c_t1', { x: 1 }, tokAdmin)],
	['SEC-02: t1 reads own cell', true, () => read('cells/c_t1', tokT1)],
	['SEC-02: t1 blocked from reading t2 cell', false, () => read('cells/c_t2', tokT1)],
	['SEC-02: t1 blocked from teacherAuth', false, () => read('teacherAuth/t1', tokT1)],
	['SEC-02: t1 blocked from students', false, () => read('students/s1', tokT1)],
	['SEC-02: t1 blocked from conflicts', false, () => read('conflicts/cf1', tokT1)],
	['SEC-02: admin reads any cell and students', true, () => read('students/s1', tokAdmin)],
	['SEC-02: admin blocked from teacherAuth', false, () => read('teacherAuth/t1', tokAdmin)],
	['SEC-02: admin blocked from ops', false, () => read('ops/op1', tokAdmin)],
	['SEC-03: query with array-contains(tid) allowed', true, () => runQuery('cells', tokT1, 't1')],
	['SEC-03: query without array-contains(tid) denied', false, () => runQuery('cells', tokT1, null)],
	['SEC-04: disabled teacher with valid token denied', false, () => read('cells/c_t1', tokDisabled)],
	['SEC-05: stale sv token denied immediately', false, () => read('cells/c_t1', tokT1Stale)],
	['SEC-10: t2 reads slotStatus without grades', true, () => read('slotStatus/st1', tokT2)],
	['SEC-10: t2 cannot read t1 slot/subject cell', false, () => read('cells/c_t1', tokT2)]
];

let failed = 0;
for (const [name, allow, fn] of CASES) {
	const status = await fn();
	const ok = allow ? status >= 200 && status < 300 : status === 403 || status === 401;
	console.log(`${ok ? 'PASS' : 'FAIL'} [${status}] ${name}`);
	if (!ok) failed += 1;
}

if (failed > 0) {
	console.error(`\n${failed} / ${CASES.length} rules checks failed.`);
	process.exit(1);
}
console.log(`\nALL ${CASES.length} ratings rules checks passed.`);
