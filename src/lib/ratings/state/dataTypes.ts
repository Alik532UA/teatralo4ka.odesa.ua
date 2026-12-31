import type {
	FieldValue,
	GroupKind,
	LessonsPerWeek,
	SemesterResult,
	SlotState,
	SlotType,
	SubjectKind
} from '../core/index.ts';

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

export function parseField(raw: unknown): FieldValue | undefined {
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

export function parseSem(raw: unknown): StoredSemData | null {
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
