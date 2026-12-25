/**
 * Предмет викладача в анкеті.
 *
 * Майстер курсу веде акторську майстерність — це видно з самого рядка «Майстер
 * курсу», тож у «Викладачах» її не повторюють. Ісачкіна, Риськіна й Примак тим,
 * у кого вони НЕ майстри, викладають інший свій предмет (мову чи сценрух), хоч
 * акторська й стоїть першою в їхньому переліку.
 *
 * Коли предметів кілька, поле лишається порожнім і людина вибирає сама: мовчки
 * вписаний перший предмет читався як правильний і так і лишався.
 */
import { MASTERS } from '#lib/data/masters';
import type { SubmissionMasterEntry, SubmissionTeacherEntry } from '#lib/schemas/submissions';

const ACTING = 'Акторська майстерність';
const SOLO_SPEECH = 'Індивідуальна сценічна мова';
/** Не предмети занять, тому в анкеті не пропонуються. */
const NOT_LESSONS = new Set(['Участь у виставах', 'Режисер']);
const SPEECH_TEACHERS = new Set(['tetiana-isachkina', 'svitlana-ryskina']);
/** Не майстер курсу — отже, не акторська. */
const ACTING_ONLY_AS_MASTER = new Set([...SPEECH_TEACHERS, 'pavlo-prymak']);

type Person = { id?: string; name?: string };

export function isCourseMaster(teacher: Person, masters: readonly SubmissionMasterEntry[]): boolean {
	const name = teacher.name?.trim().toLowerCase();
	return masters.some(
		(m) => (teacher.id && m.id === teacher.id) || (name && m.name.trim().toLowerCase() === name)
	);
}

export const splitSubjects = (subject?: string): string[] =>
	(subject ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** Що можна вибрати кнопкою під викладачем. */
export function teacherSubjectOptions(id: string | undefined, isMaster: boolean): string[] {
	const known = MASTERS.find((m) => m.id === id)?.subjects ?? [];
	const noActing = isMaster || Boolean(id && ACTING_ONLY_AS_MASTER.has(id));
	const options = known.filter((s) => !NOT_LESSONS.has(s) && !(noActing && s === ACTING));
	if (id && SPEECH_TEACHERS.has(id) && !options.includes(SOLO_SPEECH)) options.push(SOLO_SPEECH);
	return options;
}

/** Що стоїть у полі одразу після вибору: лише єдиний можливий предмет. */
export function defaultTeacherSubject(
	id: string | undefined,
	isMaster: boolean,
	suggested?: string
): string | undefined {
	if (isMaster) return undefined;
	const options = teacherSubjectOptions(id, false);
	if (options.length > 1) return undefined;
	return options[0] ?? suggested?.trim() ?? undefined;
}

/** Прибирає повтор майстра: акторську в нього, а без інших предметів — увесь рядок. */
export function withoutMasterDuplicates(
	teachers: readonly SubmissionTeacherEntry[],
	masters: readonly SubmissionMasterEntry[]
): SubmissionTeacherEntry[] {
	return teachers.flatMap((teacher) => {
		if (!isCourseMaster(teacher, masters)) return [teacher];
		const rest = splitSubjects(teacher.subject).filter((s) => s !== ACTING);
		return rest.length > 0 ? [{ ...teacher, subject: rest.join(', ') }] : [];
	});
}
