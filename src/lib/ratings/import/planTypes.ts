/** Типи планувальника імпорту: що вже є в базі, що буде записано, що показати людині. */
import type { SubjectKindName } from './defaults.ts';

export interface ExistingSubject {
	key: string;
	title: string;
	short?: string;
	kind?: string;
	order?: number;
}

export interface ExistingTeacher {
	id: string;
	displayName: string;
	shortName?: string;
	subjects?: string[];
}

export interface GroupSubjectRef {
	key: string;
	lessonsPerWeek: 1 | 2 | 3;
	order: number;
}

export interface GroupSlots {
	indSpeech: boolean;
	elective: boolean;
}

export interface ExistingGroup {
	id: string;
	code: string;
	department?: string;
	kind?: string;
	masterTeacherIds?: string[];
	subjects?: GroupSubjectRef[];
	slots?: Partial<GroupSlots>;
}

export interface ExistingEnrollment {
	studentId: string;
	groupId: string;
	displayName: string;
	no: number;
	status: string;
}

export interface ExistingAssignment {
	teacherId: string;
	groupId: string;
	subjectKey: string;
	status: string;
}

export interface ExistingData {
	yearExists: boolean;
	cardsExists: boolean;
	uiExists: boolean;
	subjects: ExistingSubject[];
	teachers: ExistingTeacher[];
	groups: ExistingGroup[];
	enrollments: ExistingEnrollment[];
	assignments: ExistingAssignment[];
	cellIds: string[];
}

export interface SubjectWrite {
	key: string;
	title: string;
	short: string;
	cardTitle: string;
	kind: SubjectKindName;
	order: number;
}

export interface ImportOps {
	year: Record<string, unknown> | null;
	cards: Record<string, unknown> | null;
	ui: Record<string, unknown> | null;
	subjects: SubjectWrite[];
	teachers: Array<{ id: string; create: boolean; displayName?: string; shortName?: string; subjects?: string[] }>;
	groups: Array<{
		id: string;
		create: boolean;
		data: Partial<{
			code: string;
			department: string;
			kind: string;
			masterTeacherIds: string[];
			subjects: GroupSubjectRef[];
			slots: GroupSlots;
		}>;
	}>;
	students: Array<{
		studentId: string;
		groupId: string;
		create: boolean;
		last: string;
		first: string;
		displayName: string;
		no: number;
		status: 'active' | 'left';
	}>;
	assignments: Array<{ teacherId: string; groupId: string; subjectKey: string; create: boolean }>;
	cells: Array<{ id: string; groupId: string; studentId: string; subjectKey: string; lessonsPerWeek: 1 | 2 | 3 }>;
	/** Групи з файлу: їхні права доступу перераховуються навіть без змін (повтор після збою). */
	touchedGroupIds: string[];
	studentCounts: Record<string, number>;
}

export interface ImportCounts {
	create: number;
	update: number;
	same: number;
}

export type ImportSummary = Record<'subjects' | 'teachers' | 'groups' | 'students' | 'assignments', ImportCounts> & {
	cells: number;
};

export interface ImportPlan {
	yearId: string;
	ops: ImportOps;
	errors: string[];
	warnings: string[];
	lines: string[];
	summary: ImportSummary;
	hash: string;
}

/** Відповідь `adminImport`: те саме для перегляду й для запису. */
export interface ImportReport {
	applied: boolean;
	errors: string[];
	warnings: string[];
	lines: string[];
	summary: ImportSummary | null;
	hash: string;
}

/** Спільний стан, який кроки планування доповнюють по черзі. */
export interface PlanContext {
	existing: ExistingData;
	yearId: string;
	ops: ImportOps;
	errors: string[];
	warnings: string[];
	lines: string[];
	summary: ImportSummary;
}
