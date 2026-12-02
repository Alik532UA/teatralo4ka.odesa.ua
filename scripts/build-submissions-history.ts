import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import legacyDates from '../src/lib/data/legacySubmissionDates.json';

export interface StaticSubmissionHistoryEntry {
	graduateId: string;
	slug: string;
	name: string;
	variant: 'graduate' | 'student';
	graduationYear: number | null;
	submittedAt: string;
	source: 'forms' | 'site';
	hasProfile: boolean;
}

const GRADUATES_INDEX = 'src/lib/data/graduates.index.json';
const PROFILES_DIR = 'static/graduates/profiles';
export const HISTORY_OUTPUT = 'static/galaxy/submissions-history.json';

interface GraduateRow {
	id: string;
	slug: string;
	code?: string;
	name: string;
	kind?: string;
	graduationYear: number | null;
	profileSize?: number;
}

interface ProfileDatesRow {
	id?: string;
	slug?: string;
	code?: string;
	name?: string;
	kind?: string;
	graduationYear?: number | null;
	submittedAt?: string;
	submissionDates?: string[];
}

const ARCHIVE_CUTOFF = '2026-11-30T23:59:59';

export function buildSubmissionsHistory(root = process.cwd()): StaticSubmissionHistoryEntry[] {
	const index = JSON.parse(readFileSync(join(root, GRADUATES_INDEX), 'utf8')) as GraduateRow[];
	const byId = new Map(index.map((g) => [g.id, g]));

	const rows: StaticSubmissionHistoryEntry[] = [];
	const seen = new Set<string>();

	const pushEntry = (
		grad: GraduateRow | undefined,
		fallback: { id: string; slug: string; name: string; kind?: string; graduationYear: number | null },
		submittedAt: string,
		source?: 'forms' | 'site',
		hasProfile = true
	) => {
		const graduateId = grad?.id ?? fallback.id;
		const key = `${graduateId}::${submittedAt}`;
		if (seen.has(key)) return;
		seen.add(key);

		const variant = (grad?.kind ?? fallback.kind) === 'student' ? 'student' : 'graduate';
		rows.push({
			graduateId,
			slug: grad ? (grad.code || grad.slug) : fallback.slug,
			name: grad?.name ?? fallback.name,
			variant,
			graduationYear: grad?.graduationYear ?? fallback.graduationYear ?? null,
			submittedAt,
			source: source ?? (submittedAt <= ARCHIVE_CUTOFF ? 'forms' : 'site'),
			hasProfile
		});
	};

	const profilesPath = join(root, PROFILES_DIR);
	if (existsSync(profilesPath)) {
		for (const file of readdirSync(profilesPath).filter((f) => f.endsWith('.json'))) {
			const data = JSON.parse(readFileSync(join(profilesPath, file), 'utf8')) as ProfileDatesRow;
			const id = data.id ?? data.slug ?? data.code ?? file.replace(/\.json$/, '');
			const dates = [
				...(Array.isArray(data.submissionDates) ? data.submissionDates : []),
				...(data.submittedAt ? [data.submittedAt] : [])
			];
			if (dates.length === 0) continue;

			const grad = byId.get(id);
			for (const dt of dates) {
				pushEntry(
					grad,
					{
						id,
						slug: data.code ?? data.slug ?? id,
						name: data.name ?? id,
						kind: data.kind,
						graduationYear: data.graduationYear ?? null
					},
					dt,
					undefined,
					true
				);
			}
		}
	}

	for (const extra of legacyDates as Array<{ graduateId: string; submittedAt: string; source?: string }>) {
		const grad = byId.get(extra.graduateId);
		if (!grad) continue;
		pushEntry(
			grad,
			{
				id: grad.id,
				slug: grad.slug,
				name: grad.name,
				kind: grad.kind,
				graduationYear: grad.graduationYear
			},
			extra.submittedAt,
			extra.source === 'site' ? 'site' : 'forms',
			Boolean(grad.profileSize)
		);
	}

	rows.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt) || a.name.localeCompare(b.name, 'uk'));
	return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const data = buildSubmissionsHistory();
	const out = join(process.cwd(), HISTORY_OUTPUT);
	mkdirSync(dirname(out), { recursive: true });
	writeFileSync(out, JSON.stringify(data, null, '\t') + '\n', 'utf8');
	console.log(`Built ${data.length} submission history records -> ${HISTORY_OUTPUT}`);
}
