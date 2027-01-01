/** Списки учнів однієї групи: той самий учень упізнається за `id` або іменем у групі. */
import type { ImportFile } from './format.ts';
import { cleanName, fingerprint, nameKey } from './names.ts';
import type { PlanContext } from './planTypes.ts';

export interface Member {
	no: number;
	status: string;
	displayName: string;
	/** Доданий або змінений цим файлом: лише через такого виникає помилка про номер. */
	touched: boolean;
}

export type Roster = Map<string, Member>;

type StudentRow = NonNullable<NonNullable<ImportFile['groups']>[number]['students']>[number];

export interface GroupTarget {
	id: string;
	code: string;
	key: string;
	index: number;
}

const splitName = (full: string): { last: string; first: string } => {
	const [last, ...rest] = cleanName(full).split(' ');
	return { last, first: rest.join(' ') };
};

export function rosterOfGroup(ctx: PlanContext, groupId: string): Roster {
	return new Map(
		ctx.existing.enrollments
			.filter((e) => e.groupId === groupId)
			.map((e) => [e.studentId, { no: e.no, status: e.status, displayName: e.displayName, touched: false }])
	);
}

export function planStudents(ctx: PlanContext, group: GroupTarget, rows: readonly StudentRow[], members: Roster): void {
	const { errors, warnings, lines, ops, summary, existing, yearId } = ctx;
	const enrollmentById = new Map(existing.enrollments.map((e) => [e.studentId, e]));
	const usedNos = new Set<number>();
	for (const m of members.values()) if (m.status !== 'left') usedNos.add(m.no);
	for (const s of rows) if (s.no !== undefined) usedNos.add(s.no);
	let nextNo = 1;
	const seen = new Set<string>();

	rows.forEach((s, si) => {
		const where = `groups[${group.index}].students[${si}] (${group.code})`;
		const parts = s.last && s.first ? { last: cleanName(s.last), first: cleanName(s.first) } : s.name ? splitName(s.name) : null;
		// Одне слово замість імені допускаємо лише для вже наявного учня (з `id`).
		if (!parts || (!parts.first && !s.id)) {
			errors.push(`${where}: потрібні прізвище та ім'я ("last" і "first" або "name": "Прізвище Ім'я").`);
			return;
		}
		const displayName = `${parts.last} ${parts.first}`.trim();
		const dedupe = nameKey(displayName);
		if (seen.has(dedupe)) {
			errors.push(`${where}: ${displayName} повторюється в групі.`);
			return;
		}
		seen.add(dedupe);

		let studentId: string | undefined = s.id;
		if (studentId) {
			const enrolled = enrollmentById.get(studentId);
			if (!enrolled) {
				errors.push(`${where}: учня з id ${studentId} немає. Приберіть "id", щоб створити нового.`);
				return;
			}
			if (enrolled.groupId !== group.id) {
				errors.push(`${where}: переведення з іншої групи імпорт не робить.`);
				return;
			}
		} else {
			studentId = [...members].find(([, m]) => nameKey(m.displayName) === dedupe)?.[0];
		}

		const had = studentId ? members.get(studentId) : undefined;
		if (studentId && had) {
			const next = {
				no: s.no ?? had.no,
				status: (s.status ?? had.status) as 'active' | 'left',
				displayName: s.id ? displayName : had.displayName
			};
			if (next.no === had.no && next.status === had.status && next.displayName === had.displayName) {
				summary.students.same += 1;
				return;
			}
			const names = s.id ? parts : splitName(had.displayName);
			ops.students.push({ studentId, groupId: group.id, create: false, ...names, ...next });
			members.set(studentId, { ...next, touched: true });
			summary.students.update += 1;
			lines.push(`~ учень ${group.code} №${next.no}: ${next.displayName}`);
			return;
		}

		if (existing.enrollments.some((e) => e.groupId !== group.id && nameKey(e.displayName) === dedupe)) {
			warnings.push(`${displayName} вже є в іншій групі: у ${group.code} буде окремий запис.`);
		}
		const seed = `${yearId}|${group.key}|${dedupe}`;
		let id = `st_${fingerprint(seed)}`;
		let n = 2;
		while (enrollmentById.has(id)) id = `st_${fingerprint(`${seed}|${n++}`)}`;
		let no = s.no;
		if (no === undefined) {
			while (usedNos.has(nextNo)) nextNo += 1;
			no = nextNo;
			usedNos.add(no);
		}
		const status = s.status ?? 'active';
		ops.students.push({ studentId: id, groupId: group.id, create: true, ...parts, displayName, no, status });
		members.set(id, { no, status, displayName, touched: true });
		summary.students.create += 1;
		lines.push(`+ учень ${group.code} №${no}: ${displayName}`);
	});

	const byNo = new Map<number, Member>();
	for (const m of members.values()) {
		if (m.status === 'left') continue;
		const other = byNo.get(m.no);
		if (other && (other.touched || m.touched)) {
			errors.push(`Група ${group.code}: №${m.no} мають двоє — ${other.displayName} і ${m.displayName}.`);
		}
		byNo.set(m.no, m);
	}
}
