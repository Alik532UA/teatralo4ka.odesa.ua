/**
 * Що про групи, майстрів і викладачів уже записано на сайті — з цього анкета
 * складає підказки й готове заповнення.
 */
import { GRADUATES, STUDENTS } from '#lib/data/graduates';
import { GROUPS } from '#lib/data/groups';
import { MASTERS } from '#lib/data/masters';
import type { SubmissionMasterEntry, SubmissionTeacherEntry } from '#lib/schemas/submissions';
import { defaultTeacherSubject, isCourseMaster } from '#lib/utils/teacherSubjects';

export function getSelectedGroupObjects(selectedGroups: string[]) {
	if (!selectedGroups.length) return [];
	const wanted = new Set(selectedGroups.map((g) => g.trim().toLowerCase()));
	return GROUPS.filter((g) => wanted.has(g.name.toLowerCase()));
}

/** Викладачі, записані в самій групі, — готове заповнення анкети (без майстрів курсу). */
export function groupTeacherPreset(
	selectedGroups: string[],
	masters: readonly SubmissionMasterEntry[]
): SubmissionTeacherEntry[] {
	const found = new Map<string, SubmissionTeacherEntry>();
	for (const g of getSelectedGroupObjects(selectedGroups)) {
		for (const t of g.teachers ?? []) {
			const name = MASTERS.find((m) => m.id === t.id)?.fullName ?? t.name;
			if (!name || found.has(t.id) || isCourseMaster({ id: t.id, name }, masters)) continue;
			const subject = t.subject ?? defaultTeacherSubject(t.id, false);
			found.set(t.id, { id: t.id, name, ...(subject ? { subject } : {}) });
		}
	}
	return [...found.values()];
}

/** Скільки одногрупників назвали кожного викладача. */
export function classmateTeachers(selectedGroups: string[]): Map<string, number> {
	const members = new Set(
		getSelectedGroupObjects(selectedGroups).flatMap((g) => [
			...(g.memberIds ?? []),
			...(g.parts ?? []).flatMap((p) => p.memberIds ?? [])
		])
	);
	const counts = new Map<string, number>();
	for (const person of [...GRADUATES, ...STUDENTS]) {
		if (!members.has(person.id)) continue;
		for (const t of person.teachers ?? []) {
			const id = typeof t === 'string' ? t : t.id;
			if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
		}
	}
	return counts;
}

/** Кого хоч раз записали майстром курсу — в анкеті чи в групі — і скільки разів. */
export function recordedMasters(): Map<string, number> {
	const counts = new Map<string, number>();
	for (const owner of [...GRADUATES, ...STUDENTS, ...GROUPS]) {
		for (const m of owner.masters ?? []) {
			const id = typeof m === 'string' ? m : m.id;
			if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
		}
	}
	return counts;
}
