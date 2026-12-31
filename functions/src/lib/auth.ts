import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { extractClientIp, isSafeDocId } from './security.ts';

export { extractClientIp, isSafeDocId };

export interface TeacherCaller {
	role: 'teacher';
	tid: string;
	sv: number;
	uid: string;
}

export interface AdminCaller {
	role: 'admin';
	uid: string;
	email: string;
}

export type AnyCaller = TeacherCaller | AdminCaller;

export function db(): Firestore {
	return getFirestore();
}

/** Перевірка безпечного ідентифікатора документа Firestore (захист від ін'єкції шляху). */
export function assertSafeDocId(value: unknown, label: string): string {
	if (!isSafeDocId(value)) {
		throw new HttpsError('invalid-argument', `Невірний ${label}`);
	}
	return value.trim();
}

/** Перевірка адміністратора на сервері (04 §3.3). */
export function requireAdmin(request: CallableRequest<unknown>): AdminCaller {
	const auth = request.auth;
	if (!auth || auth.token.role !== 'admin') {
		throw new HttpsError('permission-denied', 'Потрібен доступ адміністратора');
	}
	return {
		role: 'admin',
		uid: auth.uid,
		email: typeof auth.token.email === 'string' ? auth.token.email : auth.uid
	};
}

/** Перевірка викладача включно з миттєвим active і sv у teacherAuth (04 §4, §5.1). */
export async function requireTeacher(request: CallableRequest<unknown>): Promise<TeacherCaller> {
	const auth = request.auth;
	if (!auth || auth.token.role !== 'teacher' || typeof auth.token.tid !== 'string') {
		throw new HttpsError('unauthenticated', 'Потрібен вхід викладача');
	}
	const tid = auth.token.tid;
	const sv = Number(auth.token.sv);
	const snap = await db().collection('teacherAuth').doc(tid).get();
	if (!snap.exists || snap.data()?.active !== true || snap.data()?.sv !== sv) {
		throw new HttpsError('permission-denied', 'Сесію відкликано — увійдіть знову');
	}
	return { role: 'teacher', tid, sv, uid: auth.uid };
}

export async function requireTeacherOrAdmin(request: CallableRequest<unknown>): Promise<AnyCaller> {
	if (request.auth?.token.role === 'admin') {
		return requireAdmin(request);
	}
	return requireTeacher(request);
}

export interface AuditEntry {
	actorType: 'teacher' | 'admin' | 'system';
	actorId: string;
	action: string;
	groupId?: string;
	studentId?: string;
	subjectKey?: string;
	semester?: 1 | 2;
	field?: string;
	before?: unknown;
	after?: unknown;
	opId?: string;
	deviceId?: string;
	note?: string;
}

/** Запис у журнал audit без імен учнів та без PIN (03 §3.15). */
export function buildAuditDoc(entry: AuditEntry) {
	const now = Date.now();
	const ttlDays = entry.action.startsWith('login.') ? 180 : 730;
	const expireAt = Timestamp.fromMillis(now + ttlDays * 24 * 60 * 60 * 1000);
	const clean: Record<string, unknown> = {
		at: Timestamp.fromMillis(now),
		actorType: entry.actorType,
		actorId: entry.actorId,
		action: entry.action,
		expireAt
	};
	for (const key of ['groupId', 'studentId', 'subjectKey', 'semester', 'field', 'before', 'after', 'opId', 'deviceId', 'note'] as const) {
		if (entry[key] !== undefined) clean[key] = entry[key];
	}
	return clean;
}

export async function writeAudit(entry: AuditEntry): Promise<void> {
	await db().collection('audit').add(buildAuditDoc(entry));
}

export async function writeSecurityEvent(event: {
	type: 'lockout' | 'burst' | 'revokedLogin' | 'rosterQuery';
	teacherId?: string;
	ipHash?: string;
	count: number;
}): Promise<void> {
	const now = Date.now();
	await db().collection('securityEvents').add({
		...event,
		at: Timestamp.fromMillis(now),
		expireAt: Timestamp.fromMillis(now + 180 * 24 * 60 * 60 * 1000)
	});
}

/** Перебудова публічного списку для екрану входу (лише активні з PIN). */
export async function rebuildLoginRoster(): Promise<void> {
	const snap = await db().collection('teachers').where('active', '==', true).where('hasPin', '==', true).get();
	const teachers = snap.docs
		.map((d) => ({ id: d.id, name: String(d.data().displayName ?? d.id) }))
		.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
	await db().collection('public').doc('loginRoster').set({
		updatedAt: Timestamp.now(),
		teachers
	});
}
