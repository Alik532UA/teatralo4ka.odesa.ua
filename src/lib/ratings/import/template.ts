/** Шаблон файлу, інструкція для AI-агента й вивантаження поточних даних. */
import { SUBJECT_CATALOG } from './defaults.ts';
import type { ExistingAssignment, ExistingEnrollment, ExistingGroup, ExistingSubject, ExistingTeacher } from './plan.ts';
import { IMPORT_FORMAT, IMPORT_VERSION, type ImportFile } from './format.ts';

export function templateFile(yearId: string): ImportFile {
	return {
		format: IMPORT_FORMAT,
		version: IMPORT_VERSION,
		yearId,
		teachers: [{ id: 'prizvyshche-imia', name: "Прізвище Ім'я По батькові", subjects: ['acting'] }],
		groups: [
			{
				code: '2Е-1',
				department: 'E',
				kind: 'E',
				masterTeacherIds: ['prizvyshche-imia'],
				subjects: [{ key: 'acting', lessonsPerWeek: 2 }],
				slots: { indSpeech: true, elective: true },
				students: [{ no: 1, last: 'Прізвище', first: "Ім'я" }]
			}
		],
		assignments: [{ teacher: 'prizvyshche-imia', group: '2Е-1', subject: 'acting' }]
	};
}

export interface CurrentData {
	subjects: ExistingSubject[];
	teachers: ExistingTeacher[];
	groups: ExistingGroup[];
	enrollments: ExistingEnrollment[];
	assignments: ExistingAssignment[];
}

/** Поточні дані у форматі імпорту: агент доповнює файл, а `id` береже від дублів. */
export function exportFile(yearId: string, data: CurrentData): ImportFile {
	const code = new Map(data.groups.map((g) => [g.id, g.code]));
	return {
		format: IMPORT_FORMAT,
		version: IMPORT_VERSION,
		yearId,
		subjects: data.subjects.map((s) => ({
			key: s.key,
			title: s.title,
			...(s.short ? { short: s.short } : {}),
			...(s.kind ? { kind: s.kind as 'group' | 'slotIndSpeech' | 'slotElective' } : {}),
			...(s.order !== undefined ? { order: s.order } : {})
		})),
		teachers: data.teachers.map((t) => ({
			id: t.id,
			name: t.displayName,
			...(t.shortName ? { shortName: t.shortName } : {}),
			subjects: t.subjects ?? []
		})),
		groups: data.groups.map((g) => ({
			code: g.code,
			...(g.department ? { department: g.department as 'E' | 'T' | 'MT' | 'M' | 'ART' } : {}),
			...(g.kind ? { kind: g.kind as 'E' | 'T' } : {}),
			masterTeacherIds: g.masterTeacherIds ?? [],
			subjects: (g.subjects ?? []).map((s) => ({ key: s.key, lessonsPerWeek: s.lessonsPerWeek })),
			slots: { indSpeech: g.slots?.indSpeech === true, elective: g.slots?.elective === true },
			students: data.enrollments
				.filter((e) => e.groupId === g.id)
				.sort((a, b) => a.no - b.no)
				.map((e) => ({ id: e.studentId, no: e.no, name: e.displayName, status: e.status === 'left' ? ('left' as const) : ('active' as const) }))
		})),
		assignments: data.assignments
			.filter((a) => a.status === 'active' && code.has(a.groupId))
			.map((a) => ({ teacher: a.teacherId, group: code.get(a.groupId)!, subject: a.subjectKey }))
	};
}

/** Інструкція без прізвищ учнів: її можна спокійно віддавати агенту разом зі списками. */
export function agentInstructions(yearId: string, data: Pick<CurrentData, 'teachers' | 'groups'>): string {
	const subjects = SUBJECT_CATALOG.map((s) => `- \`${s.key}\` — ${s.title}`).join('\n');
	const teachers = data.teachers.length
		? data.teachers.map((t) => `- \`${t.id}\` — ${t.displayName}`).join('\n')
		: '- поки немає';
	const groups = data.groups.length ? data.groups.map((g) => g.code).join(', ') : 'поки немає';
	return `# Файл імпорту для рейтингів ОТШ, ${yearId}

Склади ОДИН JSON-файл (UTF-8, без коментарів) і нічого не вигадуй: чого немає в джерелах, того не пиши, а спитай.
Файл містить імена дітей: не клади його в репозиторій і не пересилай.

## Приклад
\`\`\`json
${JSON.stringify(templateFile(yearId), null, 2)}
\`\`\`

## Правила
- \`teachers[].id\` — для наявних бери зі списку нижче; для нових латиницею через дефіс. \`name\` — «Прізвище Ім'я По батькові».
- \`groups[].code\` — кирилицею, як у школі (2Е-1, 3МТ-11).
- \`department\`: E — естетичного виховання, T — театральне, MT — музичний театр, M — музичне, ART — художнє.
- \`kind\`: "E" — у таблиці є «поведінка» (Е, 1ХК, 1Т-*), "T" — «контрольний захід» (2Т–7Т, 1РТ). Для нової групи \`department\` і \`kind\` обов'язкові.
- \`lessonsPerWeek\` — 1, 2 або 3: це кількість відвідувань на тиждень, а не годин (уроки підряд = 1).
- \`slots\` — чи є в групі індивідуальне сценічне мовлення (\`indSpeech\`) і предмет за вибором (\`elective\`).
- \`students\`: \`last\`, \`first\`, \`no\` (номер у списку). Поле \`id\` — лише у вивантажених учнів; не вигадуй його.
- \`assignments\` — хто що веде: \`teacher\` (id), \`group\` (код), \`subject\` (ключ предмета, "slot:indSpeech" або "slot:elective").
- Імпорт нічого не видаляє, тож можна надсилати лише нове.

## Ключі предметів
${subjects}

Інший предмет додай у блок \`"subjects": [{ "key": "latin", "title": "Назва" }]\`.

## Уже є в базі
Групи: ${groups}

Викладачі:
${teachers}
`;
}
