import {
	collection,
	doc,
	getDocs,
	limit,
	query,
	runTransaction,
	serverTimestamp,
	setDoc,
	where
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { SAME_EMAIL_LIMIT } from '../firebase/queryLimits';
import type { ProjectAccess } from '../controllers/auth.svelte';
import { friendlyError } from './firebaseErrors';
import { noPermissions, type PermissionKey } from './userProfile';

/**
 * Записи доступів. Перелік на сторінці міг завантажитися давно, тож кожен запис —
 * транзакція, яка читає документ заново й міняє в мапі `projects` лише свої
 * проєкти. Мапа пишеться цілою, а не шляхом `projects.<id>`: у назві проєкту
 * бувають крапки, і Firestore прочитав би їх як вкладеність.
 */
type Projects = Record<string, ProjectAccess>;

/** Чого в записі немає, правила читають зі старого поля `canCreate`/`canEdit`/`canDelete`. */
const LEGACY_KEY: Partial<Record<PermissionKey, string>> = {
	canCreateArticles: 'canCreate',
	canEditArticles: 'canEdit',
	canDeleteArticles: 'canDelete',
	canCreatePages: 'canCreate',
	canEditPages: 'canEdit',
	canDeletePages: 'canDelete'
};

/**
 * Доступ із бази у формі, з якою працює сторінка: усі прапорці на місці.
 *
 * Відсутній прапорець означає те саме, що в `firebase/firestore.rules`: інакше
 * перемикач показував би «ні» на праві, яке людина має, і перше ж збереження
 * картки його забирало б.
 */
export function readableAccess(raw: ProjectAccess): ProjectAccess {
	const stored: Record<string, unknown> = { ...raw.permissions };
	const permissions = noPermissions();
	for (const key of Object.keys(permissions) as PermissionKey[]) {
		const byRole = (key === 'canManageUsers' || key === 'canManageSettings') && raw.role === 'admin';
		permissions[key] = (stored[key] ?? stored[LEGACY_KEY[key] ?? ''] ?? byRole) === true;
	}
	return { ...raw, permissions };
}

export function readableProjects(raw: Projects | undefined): Projects {
	return Object.fromEntries(Object.entries(raw ?? {}).map(([id, access]) => [id, readableAccess(access)]));
}

/** Порівняння значень, а не тексту: порядок ключів у відповіді бази не сталий. */
function sameAccess(a: ProjectAccess | undefined, b: ProjectAccess | undefined): boolean {
	if (!a || !b) return a === b;
	const left = readableAccess(a);
	const right = readableAccess(b);
	return (
		left.role === right.role &&
		(Object.keys(left.permissions) as PermissionKey[]).every(
			(key) => left.permissions[key] === right.permissions[key]
		)
	);
}

export function changedProjects(opened: Projects, edited: Projects): string[] {
	return Object.keys(edited).filter((id) => !sameAccess(opened[id], edited[id]));
}

/** Правила звіряють `lastModifiedProject` зі зміненим проєктом. */
const accessFields = (projects: Projects, changed: string) => ({
	projects,
	projectIds: Object.keys(projects),
	lastModifiedProject: changed
});

/**
 * Записує змінені проєкти. `opened` — доступи, якими їх побачила сторінка: якщо в
 * базі той самий проєкт уже інший, запис кидає `admin.users.changedElsewhere`.
 * Повертає доступи, які тепер лежать у базі.
 */
export async function saveProjectAccess(userId: string, opened: Projects, edited: Projects): Promise<Projects> {
	const changed = changedProjects(opened, edited);
	const ref = doc(db, 'users', userId);
	return runTransaction(db, async (tx) => {
		const snap = await tx.get(ref);
		const stored = (snap.data()?.projects ?? {}) as Projects;
		if (!snap.exists() || changed.some((id) => !sameAccess(opened[id], stored[id]))) {
			throw friendlyError('admin.users.changedElsewhere');
		}
		const projects = { ...stored };
		for (const id of changed) projects[id] = { ...stored[id], ...edited[id] };
		if (changed.length > 0) tx.update(ref, accessFields(projects, changed[changed.length - 1]));
		return readableProjects(projects);
	});
}

/** Прибирає один проєкт; якщо його вже прибрали, писати нема чого. */
export async function removeProjectAccess(userId: string, projectId: string): Promise<void> {
	const ref = doc(db, 'users', userId);
	await runTransaction(db, async (tx) => {
		const snap = await tx.get(ref);
		const projects = { ...(snap.data()?.projects as Projects | undefined) };
		if (!(projectId in projects)) return;
		delete projects[projectId];
		tx.update(ref, accessFields(projects, projectId));
	});
}

/** Документ людини за поштою: спершу профіль за UID, бо запрошення за поштою — лише до входу. */
async function findUserId(email: string): Promise<string | undefined> {
	const found = await getDocs(query(collection(db, 'users'), where('email', '==', email), limit(SAME_EMAIL_LIMIT)));
	const ids = found.docs.map((d) => d.id);
	return ids.find((id) => id !== email) ?? ids[0];
}

export interface AccessGrant {
	/** Малими літерами й без пробілів: вона ж стає адресою документа. */
	email: string;
	projectId: string;
	access: ProjectAccess;
	/** Документ людини, якщо вона є в завантаженому переліку. */
	knownId?: string;
	grantedBy: { uid: string; isSuperAdmin: boolean };
}

/**
 * Надає доступ до проєкту. Перелік на сторінці обрізаний стелею, тож «немає в
 * переліку» не означає «немає в базі»: наявну людину доповнюємо, а не замінюємо.
 *
 * Шукати поза переліком правила дозволяють лише суперадміну. Керівник школи пише
 * новий документ одразу — запис поверх наявного правила відхиляють самі, бо
 * `createdAt` і `_createdByUid` при оновленні міняти не можна.
 */
export async function grantProjectAccess(grant: AccessGrant): Promise<void> {
	const { email, projectId, access, grantedBy } = grant;
	const invitation = {
		email,
		isSuperAdmin: false,
		...accessFields({ [projectId]: access }, projectId),
		createdAt: serverTimestamp(),
		_createdByUid: grantedBy.uid
	};
	const id = grant.knownId ?? (grantedBy.isSuperAdmin ? await findUserId(email) : undefined);
	if (!id && !grantedBy.isSuperAdmin) {
		await setDoc(doc(db, 'users', email), invitation);
		return;
	}
	const ref = doc(db, 'users', id ?? email);
	await runTransaction(db, async (tx) => {
		const snap = await tx.get(ref);
		if (snap.exists()) {
			const projects = { ...(snap.data().projects as Projects | undefined), [projectId]: access };
			tx.update(ref, accessFields(projects, projectId));
		} else if (id) {
			throw friendlyError('admin.users.changedElsewhere');
		} else {
			tx.set(ref, invitation);
		}
	});
}
