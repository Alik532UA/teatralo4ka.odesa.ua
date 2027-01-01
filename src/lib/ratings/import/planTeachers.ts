/** Викладачі: пошук за `id` чи іменем, щоб повторний імпорт не плодив двійників. */
import type { ImportFile } from './format.ts';
import { cleanName, nameKey, shortNameOf, slugFromName } from './names.ts';
import type { SubjectBook } from './planSubjects.ts';
import type { ExistingTeacher, ImportOps, PlanContext } from './planTypes.ts';

export interface TeacherBook {
	/** За `id` або повним іменем; невідомий чи неоднозначний — `null`. */
	resolve(ref: string): string | null;
	nameOf(id: string): string;
}

type TeacherState = ExistingTeacher & { subjects: string[] };

const firstTwo = (name: string) => nameKey(name).split(' ').slice(0, 2).join(' ');

export function planTeachers(ctx: PlanContext, file: ImportFile, subjects: SubjectBook): TeacherBook {
	const { errors, warnings, lines, ops, summary } = ctx;
	const teachers = new Map<string, TeacherState>();
	for (const t of ctx.existing.teachers) teachers.set(t.id, { ...t, subjects: [...(t.subjects ?? [])] });
	const byName = (name: string) => [...teachers.values()].filter((t) => nameKey(t.displayName) === nameKey(name));
	const seen = new Set<string>();

	(file.teachers ?? []).forEach((t, i) => {
		const name = cleanName(t.name);
		const keys: string[] = [];
		for (const ref of t.subjects ?? []) {
			const subject = subjects.resolve(ref);
			if (subject) keys.push(subject.key);
			else warnings.push(`Викладач ${name}: невідомий предмет «${ref}» пропущено.`);
		}
		const named = byName(name);
		let current = t.id ? teachers.get(t.id) : named[0];
		if (!t.id && named.length > 1) {
			errors.push(`teachers[${i}]: «${name}» є двічі в базі — вкажіть id.`);
			return;
		}
		if (t.id && !current && named[0]) {
			warnings.push(`«${name}» уже є з id ${named[0].id}; новий id ${t.id} проігноровано.`);
			current = named[0];
		}
		if (!t.id && !current) {
			const near = [...teachers.values()].find((x) => firstTwo(x.displayName) === firstTwo(name));
			if (near) {
				errors.push(
					`teachers[${i}]: «${name}» схоже на «${near.displayName}» (id ${near.id}). Вкажіть цей id або інший, якщо це різні люди.`
				);
				return;
			}
		}
		let id = current?.id ?? t.id ?? slugFromName(name);
		if (!current && !t.id) {
			let n = 2;
			while (teachers.has(id)) id = `${slugFromName(name)}-${n++}`;
		}
		if (seen.has(id)) {
			errors.push(`teachers[${i}]: «${name}» повторюється у файлі.`);
			return;
		}
		seen.add(id);

		if (!current) {
			const write = {
				id,
				create: true,
				displayName: name,
				shortName: t.shortName ?? shortNameOf(name),
				subjects: [...new Set(keys)]
			};
			ops.teachers.push(write);
			teachers.set(id, write);
			summary.teachers.create += 1;
			lines.push(`+ викладач: ${name}`);
			return;
		}
		const merged = [...new Set([...current.subjects, ...keys])];
		const patch: ImportOps['teachers'][number] = { id: current.id, create: false };
		// `id` із файлу означає свідоме виправлення імені; без нього людину знайдено саме за іменем.
		if (t.id === current.id && current.displayName !== name) patch.displayName = name;
		if (t.shortName && t.shortName !== current.shortName) patch.shortName = t.shortName;
		if (merged.length !== current.subjects.length) patch.subjects = merged;
		if (Object.keys(patch).length > 2) {
			ops.teachers.push(patch);
			current.subjects = merged;
			current.displayName = patch.displayName ?? current.displayName;
			summary.teachers.update += 1;
			lines.push(`~ викладач: ${current.displayName}`);
		} else summary.teachers.same += 1;
	});

	return {
		resolve(ref) {
			if (teachers.has(ref)) return ref;
			const found = byName(ref);
			return found.length === 1 ? found[0].id : null;
		},
		nameOf: (id) => teachers.get(id)?.displayName ?? id
	};
}
