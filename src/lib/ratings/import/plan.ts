/**
 * Чиста функція «файл + те, що вже є в базі → що записати».
 *
 * Правила, які тут тримаються:
 *  - імпорт нічого не видаляє: чого немає у файлі, те не чіпається;
 *  - повторний запуск того самого файлу не створює дублів;
 *  - є хоч одна помилка — не записується нічого (це стежить сервер);
 *  - наявні оцінки не чіпаються: створюються лише клітинки, яких ще немає.
 */
import { DEFAULT_CARDS_SETTINGS, DEFAULT_SEMESTERS, DEFAULT_UI_SETTINGS } from './defaults.ts';
import type { ImportFile } from './format.ts';
import { fingerprint, groupCodeKey } from './names.ts';
import { planCells, planGroups, type GroupState } from './planGroups.ts';
import { planSubjects, type SubjectBook } from './planSubjects.ts';
import { planTeachers, type TeacherBook } from './planTeachers.ts';
import type { ExistingData, ImportCounts, ImportPlan, PlanContext } from './planTypes.ts';

export type * from './planTypes.ts';

const emptyCounts = (): ImportCounts => ({ create: 0, update: 0, same: 0 });

/** Навчальний рік і налаштування створюються лише тоді, коли їх ще немає. */
function planBase(ctx: PlanContext, file: ImportFile): void {
	const { existing, yearId, ops } = ctx;
	if (!existing.cardsExists) ops.cards = { ...DEFAULT_CARDS_SETTINGS };
	if (!existing.uiExists) ops.ui = { ...DEFAULT_UI_SETTINGS };
	if (existing.yearExists) {
		if (file.year) ctx.warnings.push(`Навчальний рік ${yearId} уже є: блок "year" пропущено.`);
		return;
	}
	const semesters = file.year?.semesters ?? DEFAULT_SEMESTERS[yearId];
	if (!semesters) {
		ctx.errors.push(`Навчального року ${yearId} ще немає: додайте у файл блок "year" з датами семестрів.`);
		return;
	}
	const sem = (s: { start: string; end: string; deadline?: string | null }) => ({
		start: s.start,
		end: s.end,
		frozen: false,
		deadline: s.deadline ?? null
	});
	ops.year = {
		id: yearId,
		status: 'active',
		semesters: { '1': sem(semesters['1']), '2': sem(semesters['2']) },
		naThreshold: file.year?.naThreshold ?? 4,
		tablesVersion: 'v1',
		calcVersion: 1,
		ui: { otherSubjects: 'hidden' }
	};
	ctx.lines.push(`+ навчальний рік ${yearId}`);
}

/** Хто який предмет веде. */
function planAssignments(
	ctx: PlanContext,
	file: ImportFile,
	subjects: SubjectBook,
	teachers: TeacherBook,
	groups: Map<string, GroupState>
): void {
	const { errors, warnings, lines, ops, summary } = ctx;
	const assigned = new Map(ctx.existing.assignments.map((a) => [`${a.teacherId}_${a.groupId}_${a.subjectKey}`, a.status]));

	(file.assignments ?? []).forEach((a, i) => {
		const teacherId = teachers.resolve(a.teacher);
		const group = groups.get(groupCodeKey(a.group));
		if (!teacherId) {
			errors.push(`assignments[${i}]: викладача «${a.teacher}» немає ні в базі, ні в блоці "teachers".`);
			return;
		}
		if (!group) {
			errors.push(`assignments[${i}]: групи ${a.group} немає ні в базі, ні в блоці "groups".`);
			return;
		}
		let subjectKey = a.subject;
		if (!a.subject.startsWith('slot:')) {
			const subject = subjects.resolve(a.subject);
			if (!subject) {
				errors.push(`assignments[${i}]: невідомий предмет «${a.subject}».`);
				return;
			}
			subjectKey =
				subject.kind === 'slotIndSpeech' ? 'slot:indSpeech' : subject.kind === 'slotElective' ? 'slot:elective' : subject.key;
		}
		const allowed =
			subjectKey === 'slot:indSpeech'
				? group.slots.indSpeech
				: subjectKey === 'slot:elective'
					? group.slots.elective
					: group.subjects.some((s) => s.key === subjectKey);
		if (!allowed) {
			errors.push(`assignments[${i}]: у групі ${group.code} немає предмета «${a.subject}».`);
			return;
		}
		const id = `${teacherId}_${group.id}_${subjectKey}`;
		const status = assigned.get(id);
		if (status === 'active') summary.assignments.same += 1;
		else if (status === 'rejected') warnings.push(`Призначення ${a.teacher} → ${group.code}, ${a.subject} раніше відхилене: не змінено.`);
		else {
			ops.assignments.push({ teacherId, groupId: group.id, subjectKey, create: status === undefined });
			assigned.set(id, 'active');
			summary.assignments[status === undefined ? 'create' : 'update'] += 1;
			lines.push(`+ призначення: ${teachers.nameOf(teacherId)} → ${group.code}, ${a.subject}`);
		}
		if (!ops.touchedGroupIds.includes(group.id)) ops.touchedGroupIds.push(group.id);
	});
}

export function planImport(file: ImportFile, existing: ExistingData): ImportPlan {
	const ctx: PlanContext = {
		existing,
		yearId: file.yearId,
		errors: [],
		warnings: [],
		lines: [],
		summary: {
			subjects: emptyCounts(),
			teachers: emptyCounts(),
			groups: emptyCounts(),
			students: emptyCounts(),
			assignments: emptyCounts(),
			cells: 0
		},
		ops: {
			year: null,
			cards: null,
			ui: null,
			subjects: [],
			teachers: [],
			groups: [],
			students: [],
			assignments: [],
			cells: [],
			touchedGroupIds: [],
			studentCounts: {}
		}
	};

	planBase(ctx, file);
	const subjects = planSubjects(ctx, file);
	const teachers = planTeachers(ctx, file, subjects);
	const { groups, rosters } = planGroups(ctx, file, subjects, teachers);
	planCells(ctx, groups.values(), rosters);
	planAssignments(ctx, file, subjects, teachers, groups);
	subjects.finish();

	const { yearId, ops, errors, warnings, lines, summary } = ctx;
	return { yearId, ops, errors, warnings, lines, summary, hash: fingerprint(JSON.stringify(ops)) };
}
