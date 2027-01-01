import { initializeApp, getApps } from 'firebase-admin/app';

if (getApps().length === 0) {
	initializeApp();
}

export { loginWithPin, confirmProfile } from './callable/auth.ts';
export {
	listGroupCodes,
	setMyGroups,
	applyChanges,
	claimSlot,
	setLessonsPerWeek,
	confirmNoSlots,
	generateCardData
} from './callable/teacher.ts';
export {
	adminIssuePins,
	adminSetTeacher,
	adminSetAssignment,
	adminResolveConflict,
	adminFreezeSemester,
	adminRevokeSessions,
	adminUnlockTeacher,
	adminRecalculate,
	adminUpdateSettings,
	adminManageGroup,
	adminManageStudent,
	adminTriggerBackup
} from './callable/admin.ts';
export { adminImport } from './callable/import.ts';
export { scheduledBackup } from './scheduled/backup.ts';
export { adminGetPins } from './callable/pins.ts';
