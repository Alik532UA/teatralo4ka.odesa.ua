import { collection, doc, limit, onSnapshot, query, where, type Unsubscribe } from 'firebase/firestore';
import {
	RATINGS_ASSIGNMENTS_LIMIT,
	RATINGS_CELLS_LIMIT,
	RATINGS_ENROLLMENTS_LIMIT,
	RATINGS_GROUPS_LIMIT,
	RATINGS_SUBJECTS_LIMIT
} from '#lib/firebase/queryLimits';
import { SvelteSet } from 'svelte/reactivity';
import {
	CONVERSION_TABLES_V1,
	DEFAULT_NA_THRESHOLD,
	computeResult,
	computeStudentReadiness,
	computeYear,
	type FieldValue,
	type GroupKind,
	type LessonsPerWeek,
	type ReadinessResult,
	type Semester,
	type SemesterFieldsInput,
	type SemesterResult,
	type SlotState,
	type SlotType,
	type SubjectKind
} from '../core/index.ts';
import { getRatingsFirebase } from '../firebase/client.ts';
import type { OutboxFieldKey } from '../outbox/idbStore.ts';
import type { SyncController } from './sync.svelte.ts';

export interface GroupRecord {
	id: string;
	yearId: string;
	code: string;
	department: string;
	kind: GroupKind;
	masterTeacherIds: string[];
	subjects: Array<{ key: string; lessonsPerWeek: LessonsPerWeek; order: number }>;
	slots: { indSpeech: boolean; elective: boolean };
	studentCount: number;
	readers: string[];
}

export interface EnrollmentRecord {
	yearId: string;
	studentId: string;
	groupId: string;
	no: number;
	displayName: string;
	status: 'active' | 'left';
	slotsConfirmedNone: boolean;
}

export interface StoredSemData {
	na: boolean;
	att?: FieldValue;
	beh?: FieldValue;
	ctl?: FieldValue;
	work?: FieldValue;
	result?: SemesterResult;
}

export interface CellRecord {
	id: string;
	yearId: string;
	groupId: string;
	studentId: string;
	subjectKey: string;
	kind: 'subject' | 'slot';
	slot?: SlotType;
	slotIndex?: number;
	teacherId?: string;
	slotState?: SlotState;
	title?: string;
	lessonsPerWeek: LessonsPerWeek;
	readers: string[];
	writers: string[];
	s1: StoredSemData | null;
	s2: StoredSemData | null;
}

export interface SlotStatusRecord {
	id: string;
	groupId: string;
	studentId: string;
	slot: SlotType;
	filled: boolean;
	activeTeacherId: string | null;
	activeTeacherName: string | null;
	claimants: number;
	hasConflict: boolean;
}

export interface AssignmentRecord {
	id: string;
	teacherId: string;
	groupId: string;
	yearId: string;
	subjectKey: string;
	kind: 'subject' | 'slot';
	status: 'active' | 'pending' | 'rejected';
}

export interface SubjectRecord {
	key: string;
	title: string;
	short: string;
	cardTitle: string;
	kind: SubjectKind;
	order: number;
}

function parseField(raw: unknown): FieldValue | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const r = raw as Record<string, unknown>;
	if (r.src === 'missed' || r.src === 'percent' || r.src === 'grade') {
		return {
			kind: 'num',
			src: r.src,
			...(typeof r.missed === 'number' ? { missed: r.missed } : {}),
			...(typeof r.percent === 'number' ? { percent: r.percent } : {}),
			...(typeof r.grade === 'number' ? { grade: r.grade } : {})
		};
	}
	return undefined;
}

function parseSem(raw: unknown): StoredSemData | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	return {
		na: Boolean(r.na),
		att: parseField(r.att),
		beh: parseField(r.beh),
		ctl: parseField(r.ctl),
		work: parseField(r.work),
		result: r.result as SemesterResult | undefined
	};
}

export class TeacherDataStore {
	yearId = $state('2026-2027');
	naThreshold = $state(DEFAULT_NA_THRESHOLD);
	semFrozen = $state<{ 1: boolean; 2: boolean }>({ 1: false, 2: false });
	subjects = $state<SubjectRecord[]>([]);
	groups = $state<GroupRecord[]>([]);
	assignments = $state<AssignmentRecord[]>([]);
	enrollments = $state<EnrollmentRecord[]>([]);
	cells = $state<CellRecord[]>([]);
	slotStatuses = $state<SlotStatusRecord[]>([]);
	lastChangeToast = $state<string | null>(null);

	private baseUnsubs: Unsubscribe[] = [];
	private groupUnsubs: Unsubscribe[] = [];

	subjectTitle(key: string): string {
		return this.subjects.find((s) => s.key === key)?.title ?? key;
	}

	subjectShort(key: string): string {
		return this.subjects.find((s) => s.key === key)?.short ?? this.subjectTitle(key);
	}

	isMasterOf(group: GroupRecord, tid: string | null): boolean {
		return Boolean(tid && group.masterTeacherIds.includes(tid));
	}

	subscribeTeacher(tid: string): void {
		this.unsubscribeAll();
		const { db } = getRatingsFirebase();

		this.baseUnsubs.push(
			onSnapshot(doc(db, 'years', this.yearId), (snap) => {
				if (!snap.exists()) return;
				const d = snap.data();
				this.naThreshold = Number(d.naThreshold ?? DEFAULT_NA_THRESHOLD);
				this.semFrozen = {
					1: Boolean(d.semesters?.['1']?.frozen),
					2: Boolean(d.semesters?.['2']?.frozen)
				};
			}),
			onSnapshot(query(collection(db, 'subjects'), limit(RATINGS_SUBJECTS_LIMIT)), (snap) => {
				this.subjects = snap.docs
					.map((d) => d.data() as SubjectRecord)
					.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
			}),
			onSnapshot(query(collection(db, 'groups'), where('readers', 'array-contains', tid), limit(RATINGS_GROUPS_LIMIT)), (snap) => {
				this.groups = snap.docs
					.map((d) => ({ ...(d.data() as Omit<GroupRecord, 'id'>), id: d.id }) as GroupRecord)
					.sort((a, b) => a.code.localeCompare(b.code, 'uk'));
			}),
			onSnapshot(
				query(collection(db, 'assignments'), where('teacherId', '==', tid), where('yearId', '==', this.yearId), limit(RATINGS_ASSIGNMENTS_LIMIT)),
				(snap) => {
					this.assignments = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentRecord, 'id'>) }));
				}
			)
		);
	}

	subscribeGroup(groupId: string, tid: string): void {
		for (const u of this.groupUnsubs) u();
		this.groupUnsubs = [];
		const { db } = getRatingsFirebase();

		this.groupUnsubs.push(
			onSnapshot(
				query(collection(db, 'enrollments'), where('groupId', '==', groupId), where('readers', 'array-contains', tid), limit(RATINGS_ENROLLMENTS_LIMIT)),
				(snap) => {
					this.enrollments = snap.docs
						.map((d) => d.data() as EnrollmentRecord)
						.sort((a, b) => a.no - b.no);
				}
			),
			onSnapshot(
				query(collection(db, 'cells'), where('groupId', '==', groupId), where('readers', 'array-contains', tid), limit(RATINGS_CELLS_LIMIT)),
				(snap) => {
					const next = snap.docs.map((d) => {
						const raw = d.data();
						return {
							...(raw as Omit<CellRecord, 'id' | 's1' | 's2'>),
							id: d.id,
							s1: parseSem(raw.s1),
							s2: parseSem(raw.s2)
						} as CellRecord;
					});
					this.cells = next;
				}
			),
			onSnapshot(
				query(collection(db, 'slotStatus'), where('groupId', '==', groupId), where('readers', 'array-contains', tid), limit(RATINGS_ENROLLMENTS_LIMIT)),
				(snap) => {
					this.slotStatuses = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SlotStatusRecord, 'id'>) }));
				}
			)
		);
	}

	effectiveInput(cell: CellRecord, sem: Semester, sync: SyncController): SemesterFieldsInput {
		const base = sem === 1 ? cell.s1 : cell.s2;
		const pick = (field: 'att' | 'beh' | 'ctl' | 'work'): FieldValue | undefined => {
			const ov = sync.getOverlayValue(cell.id, sem, field);
			if (ov) {
				if ('clear' in ov) return { kind: 'empty' };
				if ('kind' in ov) return ov;
			}
			return base?.[field];
		};
		const naOv = sync.getOverlayValue(cell.id, sem, 'na');
		const na = naOv && 'na' in naOv ? naOv.na : Boolean(base?.na);
		return {
			na,
			att: pick('att'),
			beh: pick('beh'),
			ctl: pick('ctl'),
			work: pick('work')
		};
	}

	effectiveResult(cell: CellRecord, group: GroupRecord, sem: Semester, sync: SyncController): SemesterResult {
		const input = this.effectiveInput(cell, sem, sync);
		const subjectKind: SubjectKind =
			cell.kind === 'slot' ? (cell.slot === 'indSpeech' ? 'slotIndSpeech' : 'slotElective') : 'group';
		return computeResult(input, {
			groupKind: group.kind,
			subjectKind,
			subjectKey: cell.subjectKey,
			semester: sem,
			lessonsPerWeek: cell.lessonsPerWeek,
			naThreshold: this.naThreshold,
			tables: CONVERSION_TABLES_V1
		});
	}

	effectiveYear(cell: CellRecord, group: GroupRecord, sync: SyncController) {
		return computeYear(
			this.effectiveResult(cell, group, 1, sync),
			this.effectiveResult(cell, group, 2, sync)
		);
	}

	studentReadiness(studentId: string, group: GroupRecord, sem: Semester, tid: string, sync: SyncController): ReadinessResult {
		const master = this.isMasterOf(group, tid);
		const mySubjects = new SvelteSet(
			this.assignments
				.filter((a) => a.groupId === group.id && a.status !== 'rejected' && a.kind === 'subject')
				.map((a) => a.subjectKey)
		);
		const requiredKeys = master ? group.subjects.map((s) => s.key) : group.subjects.map((s) => s.key).filter((k) => mySubjects.has(k));
		const stuCells = this.cells.filter((c) => c.studentId === studentId && c.groupId === group.id);
		const openConflictCount = this.slotStatuses.filter((s) => s.studentId === studentId && s.groupId === group.id && s.hasConflict).length;
		const enroll = this.enrollments.find((e) => e.studentId === studentId);
		return computeStudentReadiness({
			requiredSubjectKeys: requiredKeys,
			cells: stuCells.map((c) => ({
				subjectKey: c.subjectKey,
				kind: c.kind,
				slotState: c.slotState,
				result: this.effectiveResult(c, group, sem, sync)
			})),
			openConflictCount,
			slotsConfirmedNone: enroll?.slotsConfirmedNone
		});
	}

	hasOverlay(cell: CellRecord, sem: Semester, field: OutboxFieldKey, sync: SyncController): boolean {
		return sync.getOverlayValue(cell.id, sem, field) !== undefined;
	}

	unsubscribeAll(): void {
		for (const u of this.baseUnsubs) u();
		for (const u of this.groupUnsubs) u();
		this.baseUnsubs = [];
		this.groupUnsubs = [];
	}
}
