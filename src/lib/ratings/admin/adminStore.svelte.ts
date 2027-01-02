import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import {
	RATINGS_ASSIGNMENTS_LIMIT,
	RATINGS_AUDIT_LIMIT,
	RATINGS_BACKUPS_LIMIT,
	RATINGS_CELLS_LIMIT,
	RATINGS_CONFLICTS_LIMIT,
	RATINGS_ENROLLMENTS_LIMIT,
	RATINGS_GROUPS_LIMIT,
	RATINGS_SECURITY_LIMIT,
	RATINGS_SUBJECTS_LIMIT,
	RATINGS_TEACHERS_LIMIT,
	RATINGS_YEARS_LIMIT
} from '#lib/firebase/queryLimits';
import { SvelteSet } from 'svelte/reactivity';
import { getRatingsFirebase } from '../firebase/client.ts';
import { DEFAULT_YEAR_ID } from '../schemas/index.ts';
import type { AssignmentRecord, CellRecord, EnrollmentRecord, GroupRecord, SubjectRecord } from '../state/data.svelte.ts';

type RatingsDb = ReturnType<typeof getRatingsFirebase>['db'];

export interface AdminTeacherRow {
	id: string;
	displayName: string;
	shortName: string;
	subjects: string[];
	active: boolean;
	hasPin: boolean;
	profileConfirmedAt: unknown | null;
	profileNeedsFix?: boolean;
}

export interface AdminConflictRow {
	id: string;
	yearId: string;
	groupId: string;
	studentId: string;
	slot: string;
	state: 'open' | 'resolved';
	claimants: Array<{ teacherId: string; name: string; cellId: string; state: string }>;
	resolution?: { by: string; decision: string; note: string };
}

export interface AdminAuditRow {
	id: string;
	at?: unknown;
	actorType: string;
	actorId: string;
	action: string;
	groupId?: string;
	studentId?: string;
	subjectKey?: string;
	before?: unknown;
	after?: unknown;
}

export interface AdminSecurityEvent {
	id: string;
	type: string;
	teacherId?: string;
	count: number;
	at?: unknown;
}

export interface AdminBackupRow {
	id: string;
	kind: string;
	path: string;
	counts?: Record<string, number>;
	status: string;
	at?: unknown;
}

export class AdminRatingsStore {
	loading = $state(false);
	error = $state<string | null>(null);
	yearId = $state(DEFAULT_YEAR_ID);
	/** Усі роки в базі й той із них, який бачать викладачі. */
	years = $state<string[]>([]);
	currentYearId = $state(DEFAULT_YEAR_ID);
	/** Рік з адреси сторінки; `null` — поточний. */
	requestedYear: string | null = null;
	private loadSeq = 0;
	yearDoc = $state<Record<string, unknown> | null>(null);
	cardsSettings = $state<Record<string, unknown>>({});
	teachers = $state<AdminTeacherRow[]>([]);
	subjects = $state<SubjectRecord[]>([]);
	groups = $state<GroupRecord[]>([]);
	enrollments = $state<EnrollmentRecord[]>([]);
	cells = $state<CellRecord[]>([]);
	assignments = $state<AssignmentRecord[]>([]);
	conflicts = $state<AdminConflictRow[]>([]);
	audit = $state<AdminAuditRow[]>([]);
	securityEvents = $state<AdminSecurityEvent[]>([]);
	backups = $state<AdminBackupRow[]>([]);

	subjectTitle(key: string): string {
		return this.subjects.find((s) => s.key === key)?.title ?? key;
	}

	teacherName(id: string): string {
		return this.teachers.find((t) => t.id === id)?.displayName ?? id;
	}

	studentName(studentId: string): string {
		return this.enrollments.find((e) => e.studentId === studentId)?.displayName ?? studentId;
	}

	groupCode(groupId: string): string {
		return this.groups.find((g) => g.id === groupId)?.code ?? groupId;
	}

	/** `silent` — перечитати без «завантаження», щоб вкладка не втратила свій стан і повідомлення. */
	async loadAll(options: { silent?: boolean } = {}): Promise<void> {
		this.loading = !options.silent;
		this.error = null;
		const seq = ++this.loadSeq;
		try {
			const { db } = getRatingsFirebase();
			const [yearsSnap, uiSnap] = await Promise.all([
				getDocs(query(collection(db, 'years'), limit(RATINGS_YEARS_LIMIT))),
				getDoc(doc(db, 'settings', 'ui'))
			]);
			if (seq !== this.loadSeq) return;
			this.years = yearsSnap.docs.map((d) => d.id).sort();
			this.currentYearId = String(uiSnap.data()?.currentYearId ?? DEFAULT_YEAR_ID);
			const asked = this.requestedYear;
			const wanted = asked && this.years.includes(asked) ? asked : this.currentYearId;
			if (wanted !== this.yearId) {
				// Дані іншого року не мають стояти під новою назвою.
				this.clear();
				this.loading = true;
				this.yearId = wanted;
			}
			const [
				ySnap,
				cSetSnap,
				tSnap,
				subSnap,
				gSnap,
				eSnap,
				cellSnap,
				aSnap,
				cfSnap,
				auSnap,
				secSnap,
				bkSnap
			] = await Promise.all([
				getDoc(doc(db, 'years', this.yearId)),
				getDoc(doc(db, 'settings', 'cards')),
				getDocs(query(collection(db, 'teachers'), limit(RATINGS_TEACHERS_LIMIT))),
				getDocs(query(collection(db, 'subjects'), limit(RATINGS_SUBJECTS_LIMIT))),
				getDocs(query(collection(db, 'groups'), where('yearId', '==', this.yearId), limit(RATINGS_GROUPS_LIMIT))),
				getDocs(query(collection(db, 'enrollments'), where('yearId', '==', this.yearId), limit(RATINGS_ENROLLMENTS_LIMIT))),
				getDocs(query(collection(db, 'cells'), where('yearId', '==', this.yearId), limit(RATINGS_CELLS_LIMIT))),
				getDocs(query(collection(db, 'assignments'), where('yearId', '==', this.yearId), limit(RATINGS_ASSIGNMENTS_LIMIT))),
				getDocs(query(collection(db, 'conflicts'), where('yearId', '==', this.yearId), limit(RATINGS_CONFLICTS_LIMIT))),
				getDocs(query(collection(db, 'audit'), orderBy('at', 'desc'), limit(RATINGS_AUDIT_LIMIT))),
				getDocs(query(collection(db, 'securityEvents'), orderBy('at', 'desc'), limit(RATINGS_SECURITY_LIMIT))),
				getDocs(query(collection(db, 'backups'), orderBy('at', 'desc'), limit(RATINGS_BACKUPS_LIMIT)))
			]);
			if (seq !== this.loadSeq) return;
			this.yearDoc = ySnap.exists() ? (ySnap.data() as Record<string, unknown>) : null;
			this.cardsSettings = cSetSnap.exists() ? (cSetSnap.data() as Record<string, unknown>) : {};
			this.teachers = tSnap.docs
				.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminTeacherRow, 'id'>) }))
				.sort((a, b) => a.displayName.localeCompare(b.displayName, 'uk'));
			this.subjects = subSnap.docs
				.map((d) => d.data() as SubjectRecord)
				.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
			this.groups = gSnap.docs
				.map((d) => ({ ...(d.data() as Omit<GroupRecord, 'id'>), id: d.id }) as GroupRecord)
				.sort((a, b) => a.code.localeCompare(b.code, 'uk'));
			this.enrollments = eSnap.docs.map((d) => d.data() as EnrollmentRecord);
			this.cells = cellSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CellRecord, 'id'>) }));
			this.assignments = aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentRecord, 'id'>) }));
			this.conflicts = cfSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminConflictRow, 'id'>) }));
			this.audit = auSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAuditRow, 'id'>) }));
			this.securityEvents = secSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminSecurityEvent, 'id'>) }));
			this.backups = bkSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminBackupRow, 'id'>) }));
		} catch (e) {
			this.error = e instanceof Error ? e.message : 'Не вдалося завантажити дані адмін-панелі.';
		} finally {
			if (seq === this.loadSeq) this.loading = false;
		}
	}

	/**
	 * Точкові оновлення після дрібних адмін-дій. Повний `loadAll()` читає весь рік
	 * (клітинки, записи, журнал…): на реальних даних це тисячі читань Firestore й
	 * кілька секунд заблокованого інтерфейсу — на зміну одного прапорця «семестр
	 * закритий». Тож тут перечитується лише те, що дія справді змінила, плюс журнал.
	 */
	private async refreshParts(read: (db: RatingsDb) => Promise<void>): Promise<void> {
		this.error = null;
		try {
			const { db } = getRatingsFirebase();
			await read(db);
			const auSnap = await getDocs(query(collection(db, 'audit'), orderBy('at', 'desc'), limit(RATINGS_AUDIT_LIMIT)));
			this.audit = auSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAuditRow, 'id'>) }));
		} catch (e) {
			this.error = e instanceof Error ? e.message : 'Не вдалося оновити дані адмін-панелі.';
		}
	}

	/** Рік і налаштування карток: після закриття/відкриття семестру та збереження налаштувань. */
	async refreshYear(): Promise<void> {
		await this.refreshParts(async (db) => {
			const [ySnap, cSetSnap] = await Promise.all([
				getDoc(doc(db, 'years', this.yearId)),
				getDoc(doc(db, 'settings', 'cards'))
			]);
			this.yearDoc = ySnap.exists() ? (ySnap.data() as Record<string, unknown>) : null;
			this.cardsSettings = cSetSnap.exists() ? (cSetSnap.data() as Record<string, unknown>) : {};
		});
	}

	/** Викладачі: після видачі PIN, вмикання/вимикання та додавання викладача. */
	async refreshTeachers(): Promise<void> {
		await this.refreshParts(async (db) => {
			const tSnap = await getDocs(query(collection(db, 'teachers'), limit(RATINGS_TEACHERS_LIMIT)));
			this.teachers = tSnap.docs
				.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminTeacherRow, 'id'>) }))
				.sort((a, b) => a.displayName.localeCompare(b.displayName, 'uk'));
		});
	}

	/** Резервні копії: після ручного запуску копіювання. */
	async refreshBackups(): Promise<void> {
		await this.refreshParts(async (db) => {
			const bkSnap = await getDocs(query(collection(db, 'backups'), orderBy('at', 'desc'), limit(RATINGS_BACKUPS_LIMIT)));
			this.backups = bkSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminBackupRow, 'id'>) }));
		});
	}

	clear(): void {
		this.yearDoc = null;
		this.cardsSettings = {};
		this.teachers = [];
		this.subjects = [];
		this.groups = [];
		this.enrollments = [];
		this.cells = [];
		this.assignments = [];
		this.conflicts = [];
		this.audit = [];
		this.securityEvents = [];
		this.backups = [];
		this.error = null;
	}

	fillPercent(semester: 1 | 2): number {
		const groupCells = this.cells.filter((c) => c.kind === 'subject');
		if (groupCells.length === 0) return 0;
		const filled = groupCells.filter((c) => {
			const sem = semester === 1 ? c.s1 : c.s2;
			const st = sem?.result?.state;
			return st === 'num' || st === 'NA';
		}).length;
		return Math.round((filled / groupCells.length) * 100);
	}

	integrityIssues(): string[] {
		const issues: string[] = [];
		const groupIds = new SvelteSet(this.groups.map((g) => g.id));
		const orphanCells = this.cells.filter((c) => !groupIds.has(c.groupId));
		if (orphanCells.length > 0) issues.push(`Клітинок без групи: ${orphanCells.length}`);

		for (const g of this.groups) {
			for (const s of g.subjects) {
				const assigned = this.assignments.filter(
					(a) => a.groupId === g.id && a.subjectKey === s.key && a.status !== 'rejected'
				);
				if (assigned.length === 0) {
					issues.push(`${g.code} · ${this.subjectTitle(s.key)}: немає призначеного викладача`);
				}
			}
		}

		const openConflicts = this.conflicts.filter((c) => c.state === 'open').length;
		if (openConflicts > 0) issues.push(`Відкритих суперечностей за слотами: ${openConflicts}`);
		return issues;
	}
}
