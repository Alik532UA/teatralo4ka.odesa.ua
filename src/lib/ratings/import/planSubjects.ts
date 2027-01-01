/** Довідник предметів: наявні, з файлу та з вбудованого каталогу, коли на них посилаються. */
import { SUBJECT_CATALOG, type SubjectKindName } from './defaults.ts';
import type { ImportFile } from './format.ts';
import { cleanName, nameKey } from './names.ts';
import type { PlanContext, SubjectWrite } from './planTypes.ts';

export interface SubjectBook {
	/** За ключем, назвою або іншим написанням; невідомий — `null`. */
	resolve(ref: string): SubjectWrite | null;
	/** Записати в план усе, що треба створити чи змінити. Викликати останнім. */
	finish(): void;
}

export function planSubjects(ctx: PlanContext, file: ImportFile): SubjectBook {
	const subjects = new Map<string, SubjectWrite>();
	for (const s of ctx.existing.subjects) {
		subjects.set(s.key, {
			key: s.key,
			title: s.title,
			short: s.short ?? s.title,
			cardTitle: s.title,
			kind: (s.kind as SubjectKindName) ?? 'group',
			order: s.order ?? 500
		});
	}
	const added = new Set<string>();
	const changed = new Set<string>();
	const addFromCatalog = (key: string) => {
		const c = SUBJECT_CATALOG.find((x) => x.key === key);
		if (!c || subjects.has(key)) return;
		subjects.set(key, { key, title: c.title, short: c.short, cardTitle: c.title, kind: c.kind, order: c.order });
		added.add(key);
	};

	for (const s of file.subjects ?? []) {
		const current = subjects.get(s.key);
		const base = current ?? SUBJECT_CATALOG.find((x) => x.key === s.key);
		const next: SubjectWrite = {
			key: s.key,
			title: cleanName(s.title),
			short: s.short ?? base?.short ?? cleanName(s.title),
			cardTitle: cleanName(s.title),
			kind: s.kind ?? base?.kind ?? 'group',
			order: s.order ?? base?.order ?? 500
		};
		if (!current) added.add(s.key);
		else if ((['title', 'short', 'kind', 'order'] as const).some((f) => current[f] !== next[f])) changed.add(s.key);
		else ctx.summary.subjects.same += 1;
		subjects.set(s.key, next);
	}
	// Порожній довідник — заводимо його цілком, інакше в адмінці не буде з чого вибирати.
	if (ctx.existing.subjects.length === 0) for (const c of SUBJECT_CATALOG) addFromCatalog(c.key);

	return {
		resolve(ref) {
			const raw = ref.trim();
			const wanted = nameKey(raw);
			const known = subjects.get(raw);
			if (known) return known;
			for (const s of subjects.values()) if (nameKey(s.title) === wanted) return s;
			const c = SUBJECT_CATALOG.find(
				(x) => x.key === raw || nameKey(x.title) === wanted || x.aliases?.some((a) => nameKey(a) === wanted)
			);
			if (!c) return null;
			addFromCatalog(c.key);
			return subjects.get(c.key) ?? null;
		},
		finish() {
			ctx.ops.subjects = [...new Set([...added, ...changed])].map((k) => subjects.get(k)!);
			ctx.summary.subjects.create = added.size;
			ctx.summary.subjects.update = changed.size;
		}
	};
}
