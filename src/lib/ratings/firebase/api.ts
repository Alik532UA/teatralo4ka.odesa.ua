import type { ImportReport } from '../import/plan.ts';
import { httpsCallable } from 'firebase/functions';
import type { LessonsPerWeek, Semester, SlotType } from '../core/index.ts';
import type { ApplyChangeResult } from '../outbox/flush.ts';
import type { OutboxFieldKey, OutboxValue } from '../outbox/idbStore.ts';
import { getRatingsFirebase } from './client.ts';

function callFn<Req, Res>(name: string, timeoutMs = 20_000) {
	return async (payload: Req): Promise<Res> => {
		const { functions } = getRatingsFirebase();
		const fn = httpsCallable<Req, Res>(functions, name, { timeout: timeoutMs });
		const res = await fn(payload);
		return res.data;
	};
}

export interface LoginResponse {
	token: string;
	serverTime: number;
	profile: {
		id: string;
		displayName: string;
		shortName: string;
		subjects: string[];
		profileConfirmedAt: unknown | null;
	};
}

export interface GroupCatalogEntry {
	id: string;
	yearId: string;
	code: string;
	kind: 'E' | 'T';
	subjects: Array<{ key: string; lessonsPerWeek: LessonsPerWeek; order: number }>;
}

export const ratingsApi = {
	loginWithPin: callFn<{ teacherId: string; pin: string; deviceId: string }, LoginResponse>('loginWithPin'),
	confirmProfile: callFn<{ ok: boolean }, { ok: boolean }>('confirmProfile'),
	listGroupCodes: callFn<{ yearId?: string }, { groups: GroupCatalogEntry[] }>('listGroupCodes'),
	setMyGroups: callFn<
		{ yearId: string; selections: Array<{ groupId: string; subjectKey: string }> },
		{ ok: boolean; groups: string[]; ignoredRejected?: string[] }
	>('setMyGroups'),
	applyChanges: callFn<
		{
			opId: string;
			changes: Array<{ cellId: string; sem: Semester; field: OutboxFieldKey; value: OutboxValue; t: number }>;
		},
		{ results: ApplyChangeResult[]; serverTime: number }
	>('applyChanges'),
	claimSlot: callFn<{ studentId: string; slot: SlotType; yearId?: string; title?: string }, { cellId: string; slotState: string; conflict: boolean }>('claimSlot'),
	setLessonsPerWeek: callFn<{ groupId: string; subjectKey: string; value: LessonsPerWeek }, { ok: boolean; updatedCells: number }>('setLessonsPerWeek'),
	confirmNoSlots: callFn<{ studentId: string; yearId?: string; value: boolean }, { ok: boolean }>('confirmNoSlots'),
	generateCardData: callFn<
		{ groupId: string; studentId?: string; semester: Semester | 'year' },
		{
			group: Record<string, unknown>;
			settings: Record<string, unknown>;
			subjects: Array<Record<string, unknown>>;
			teachers: Array<{ id: string; displayName: string; shortName: string }>;
			enrollments: Array<Record<string, unknown>>;
			cells: Array<Record<string, unknown>>;
			openConflicts: Array<{ studentId: string; slot: string }>;
		}
	>('generateCardData'),
	adminIssuePins: callFn<
		{ teacherIds: string[] | 'all' },
		{ issued: Array<{ id: string; name: string; pin: string }>; failed?: Array<{ id: string; reason: string }>; skipped?: string[] }
	>('adminIssuePins', 300_000),
	adminGetPins: callFn<Record<string, never>, { pins: Record<string, string> }>('adminGetPins'),
	adminSetTeacher: callFn<{ teacherId: string; create?: boolean; patch?: Record<string, unknown> }, { ok: boolean }>('adminSetTeacher'),
	adminSetAssignment: callFn<{ teacherId: string; groupId: string; yearId?: string; subjectKey: string; status: 'active' | 'pending' | 'rejected' | 'delete' }, { ok: boolean }>('adminSetAssignment'),
	adminResolveConflict: callFn<
		{ conflictId: string; decision: 'keepActive' | 'both' | 'replace' | 'reject'; targetTeacherId?: string; winnerTeacherId?: string; note?: string },
		{ ok: boolean; state?: 'open' | 'resolved'; missingCellIds?: string[] }
	>('adminResolveConflict'),
	adminFreezeSemester: callFn<{ yearId: string; semester: Semester; frozen: boolean }, { ok: boolean }>('adminFreezeSemester'),
	adminRevokeSessions: callFn<{ teacherId: string }, { ok: boolean; count: number }>('adminRevokeSessions'),
	adminUnlockTeacher: callFn<{ teacherId: string }, { ok: boolean }>('adminUnlockTeacher'),
	adminRecalculate: callFn<
		{ yearId?: string; groupId?: string; dryRun: boolean; expectedDiffHash?: string },
		{ dryRun: boolean; totalCells: number; changedCount: number; diffHash?: string; diffs: Array<Record<string, unknown>> }
	>('adminRecalculate', 300_000),
	adminUpdateSettings: callFn<{ target: 'year' | 'cards' | 'ui'; yearId?: string; patch: Record<string, unknown> }, { ok: boolean }>('adminUpdateSettings'),
	adminManageGroup: callFn<{ group: Record<string, unknown>; create?: boolean; generateCells?: boolean }, { ok: boolean }>('adminManageGroup'),
	adminManageStudent: callFn<
		{ yearId?: string; groupId: string; studentId: string; last?: string; first?: string; no?: number; status?: 'active' | 'left' },
		{ ok: boolean; createdCells?: number }
	>('adminManageStudent'),
	adminImport: callFn<{ file: unknown; apply?: boolean; planHash?: string }, ImportReport>('adminImport', 300_000),
	adminTriggerBackup: callFn<Record<string, never>, { ok: boolean; path: string; counts: Record<string, number> }>('adminTriggerBackup', 300_000)
};
