/** Групи з файлу: створення, доповнення предметами й майстрами, списки та клітинки оцінок. */
import type { ImportFile } from './format.ts';
import { cleanGroupCode, groupCodeKey } from './names.ts';
import { planStudents, rosterOfGroup, type Roster } from './planStudents.ts';
import type { SubjectBook } from './planSubjects.ts';
import type { TeacherBook } from './planTeachers.ts';
import type { ExistingGroup, GroupSlots, GroupSubjectRef, ImportOps, PlanContext } from './planTypes.ts';

export interface GroupState extends ExistingGroup {
	subjects: GroupSubjectRef[];
	slots: GroupSlots;
}

type GroupRow = NonNullable<ImportFile['groups']>[number];

const slotsOf = (g?: ExistingGroup): GroupSlots => ({
	indSpeech: g?.slots?.indSpeech === true,
	elective: g?.slots?.elective === true
});

/** Предмети групи після імпорту; уроки на тиждень у наявних не змінюються. */
function mergeSubjects(ctx: PlanContext, code: string, row: GroupRow, current: GroupState | undefined, subjects: SubjectBook) {
	const list: GroupSubjectRef[] = [...(current?.subjects ?? [])];
	const slots: GroupSlots = {
		indSpeech: row.slots?.indSpeech ?? current?.slots.indSpeech ?? false,
		elective: row.slots?.elective ?? current?.slots.elective ?? false
	};
	const added: string[] = [];
	for (const ref of row.subjects ?? []) {
		const subject = subjects.resolve(ref.key);
		if (!subject) {
			ctx.errors.push(`Група ${code}: невідомий предмет «${ref.key}». Додайте його в блок "subjects".`);
			continue;
		}
		if (subject.kind === 'slotIndSpeech') slots.indSpeech = true;
		else if (subject.kind === 'slotElective') slots.elective = true;
		else {
			const had = list.find((s) => s.key === subject.key);
			if (!had) {
				list.push({ key: subject.key, lessonsPerWeek: ref.lessonsPerWeek ?? 2, order: (list.length + 1) * 10 });
				added.push(subject.title);
				if (ref.lessonsPerWeek === undefined) {
					ctx.warnings.push(`Група ${code}, ${subject.title}: не вказано уроків на тиждень, взято 2.`);
				}
			} else if (ref.lessonsPerWeek !== undefined && ref.lessonsPerWeek !== had.lessonsPerWeek) {
				ctx.warnings.push(`Група ${code}, ${subject.title}: уроків на тиждень імпорт не змінює (зараз ${had.lessonsPerWeek}).`);
			}
		}
	}
	return { list, slots, added };
}

export function planGroups(
	ctx: PlanContext,
	file: ImportFile,
	subjects: SubjectBook,
	teachers: TeacherBook
): { groups: Map<string, GroupState>; rosters: Map<string, Roster> } {
	const { errors, warnings, lines, ops, summary, yearId } = ctx;
	const groups = new Map<string, GroupState>();
	for (const g of ctx.existing.groups) {
		groups.set(groupCodeKey(g.code), { ...g, subjects: [...(g.subjects ?? [])], slots: slotsOf(g) });
	}
	const rosters = new Map<string, Roster>();
	const seen = new Set<string>();

	(file.groups ?? []).forEach((row, index) => {
		const code = cleanGroupCode(row.code);
		const key = groupCodeKey(code);
		if (seen.has(key)) {
			errors.push(`groups[${index}]: група ${code} повторюється у файлі.`);
			return;
		}
		seen.add(key);
		const current = groups.get(key);
		if (!current && (!row.department || !row.kind)) {
			errors.push(`groups[${index}]: для нової групи ${code} потрібні "department" і "kind".`);
			return;
		}
		const groupId = current?.id ?? `${yearId}_${code}`;
		const { list, slots, added } = mergeSubjects(ctx, code, row, current, subjects);

		const masters = [...(current?.masterTeacherIds ?? [])];
		for (const ref of row.masterTeacherIds ?? []) {
			const tid = teachers.resolve(ref);
			if (!tid) errors.push(`Група ${code}: майстра курсу «${ref}» немає ні в базі, ні в блоці "teachers".`);
			else if (!masters.includes(tid)) masters.push(tid);
		}

		if (!current) {
			ops.groups.push({
				id: groupId,
				create: true,
				data: { code, department: row.department, kind: row.kind, masterTeacherIds: masters, subjects: list, slots }
			});
			summary.groups.create += 1;
			lines.push(`+ група ${code}`);
		} else {
			if ((row.kind && row.kind !== current.kind) || (row.department && row.department !== current.department)) {
				warnings.push(`Група ${code}: тип і відділення імпорт не змінює.`);
			}
			const data: ImportOps['groups'][number]['data'] = {};
			if (added.length > 0) data.subjects = list;
			if (masters.length !== (current.masterTeacherIds ?? []).length) data.masterTeacherIds = masters;
			if (slots.indSpeech !== current.slots.indSpeech || slots.elective !== current.slots.elective) data.slots = slots;
			if (Object.keys(data).length > 0) {
				ops.groups.push({ id: groupId, create: false, data });
				summary.groups.update += 1;
				lines.push(`~ група ${code}${added.length ? `: +${added.join(', ')}` : ''}`);
			} else summary.groups.same += 1;
		}
		groups.set(key, { id: groupId, code, kind: current?.kind ?? row.kind, masterTeacherIds: masters, subjects: list, slots });
		ops.touchedGroupIds.push(groupId);

		const members = rosterOfGroup(ctx, groupId);
		rosters.set(groupId, members);
		planStudents(ctx, { id: groupId, code, key, index }, row.students ?? [], members);
	});

	return { groups, rosters };
}

/** Клітинки оцінок: лише відсутні, тож наявні оцінки не чіпаються. */
export function planCells(ctx: PlanContext, groups: Iterable<GroupState>, rosters: Map<string, Roster>): void {
	const { ops, yearId } = ctx;
	const cellIds = new Set(ctx.existing.cellIds);
	for (const group of groups) {
		const members = rosters.get(group.id);
		if (!members) continue;
		let active = 0;
		for (const [studentId, m] of members) {
			if (m.status === 'left') continue;
			active += 1;
			for (const subject of group.subjects) {
				const id = `${yearId}_${studentId}_${subject.key}`;
				if (cellIds.has(id)) continue;
				cellIds.add(id);
				ops.cells.push({ id, groupId: group.id, studentId, subjectKey: subject.key, lessonsPerWeek: subject.lessonsPerWeek });
			}
		}
		ops.studentCounts[group.id] = active;
	}
	ctx.summary.cells = ops.cells.length;
}
