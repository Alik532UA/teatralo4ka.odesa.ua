import { groupTeacherPreset } from '#lib/utils/questionnaireRecords';
import { defaultTeacherSubject, isCourseMaster } from '#lib/utils/teacherSubjects';
import { graduateAddress, hasProfile, type GraduateIndexEntry, type GraduateTeacher } from '#lib/data/graduates';
import { getGroupsByMember } from '#lib/data/groups';
import { MASTERS, relationSubjects } from '#lib/data/masters';
import type {
	SubmissionDepartment,
	SubmissionExistingAvatarDecision,
	SubmissionMasterEntry,
	SubmissionPlayEntry,
	SubmissionTeacherEntry,
	SubmissionVariant
} from '#lib/schemas/submissions';
import { cachedGraduateProfile, ensureGraduateProfile } from '#lib/services/graduateProfiles.svelte';
import { parseDraftJson } from './questionnaireHelpers';

/** Чи належить збережена чернетка саме переданій людині. */
export function isDraftForPerson(rawDraft: string | null, personId: string): boolean {
	if (!rawDraft) return false;
	const parsed = parseDraftJson(rawDraft) as { existingGraduateId?: string } | null;
	return parsed?.existingGraduateId === personId;
}

export function buildExistingAvatarDecisions(
	person: Pick<GraduateIndexEntry, 'slug' | 'hasPhoto' | 'photoCount'>
): SubmissionExistingAvatarDecision[] {
	if (!person.hasPhoto) return [];
	const total = Math.max(1, person.photoCount ?? 1);
	const out: SubmissionExistingAvatarDecision[] = [
		{
			url: `/graduates/${person.slug}-192.webp`,
			label: 'Основна аватарка на сайті',
			isPrimary: true,
			action: 'keep'
		}
	];
	for (let i = 2; i <= total; i++) {
		out.push({
			url: `/graduates/${person.slug}-${i}-192.webp`,
			label: `Додаткова аватарка #${i}`,
			isPrimary: false,
			action: 'keep'
		});
	}
	return out;
}

function mapTeachersPrefill(
	raw: ReadonlyArray<string | GraduateTeacher> | undefined,
	masters: readonly SubmissionMasterEntry[]
): SubmissionTeacherEntry[] {
	if (!raw?.length) return [];
	return raw
		.map((t): SubmissionTeacherEntry | null => {
			const tid = typeof t === 'string' ? t : t.id;
			const found = tid ? MASTERS.find((x) => x.id === tid) : undefined;
			const name = found?.fullName ?? (typeof t === 'object' ? t.name : tid) ?? '';
			if (!name.trim()) return null;
			const relSubs = typeof t === 'object' ? relationSubjects(t) : [];
			const isMaster = isCourseMaster({ id: tid, name }, masters);
			const subject = relSubs.length > 0 ? relSubs.join(', ') : defaultTeacherSubject(tid, isMaster);
			return { ...(tid ? { id: tid } : {}), name, ...(subject ? { subject } : {}) };
		})
		.filter((t): t is SubmissionTeacherEntry => t !== null);
}

export function extractIndexPrefill(person: GraduateIndexEntry, variant: SubmissionVariant) {
	const departments = person.departments?.filter((d): d is SubmissionDepartment =>
		['theatre', 'art', 'music', 'vocal'].includes(d)
	);
	const masters: SubmissionMasterEntry[] = (person.masters ?? [])
		.map((m) => {
			const mid = typeof m === 'string' ? m : (m.id ?? '');
			if (!mid) return null;
			const found = MASTERS.find((x) => x.id === mid);
			return { id: mid, name: found?.fullName ?? mid };
		})
		.filter((m): m is { id: string; name: string } => m !== null);

	const lowerSlug = person.slug ? person.slug.toLowerCase() : '';
	const nickname =
		person.slug && person.slug !== person.id && /^[a-z0-9_-]{2,80}$/.test(lowerSlug)
			? lowerSlug
			: undefined;

	return {
		existingGraduateId: person.id,
		hasPhoto: Boolean(person.hasPhoto),
		existingAvatarActions: buildExistingAvatarDecisions(person),
		name: person.name,
		graduationYear: variant === 'graduate' && person.graduationYear ? person.graduationYear : undefined,
		enrollmentYear: person.enrollmentYears?.[0],
		departments: departments && departments.length > 0 ? departments : undefined,
		nickname,
		groups: getGroupsByMember(person.id).map((g) => g.name),
		masters,
		teachers: person.teachers?.length
			? mapTeachersPrefill(person.teachers, masters)
			: groupTeacherPreset(getGroupsByMember(person.id).map((g) => g.name), masters)
	};
}

export function extractProfilePrefill(profile: {
	bio?: string[];
	plays?: Array<{ year?: number | null; playId?: string; text: string; role?: string }>;
	socials?: Array<{ network: string; url: string }>;
	teachers?: Array<string | GraduateTeacher>;
	masters?: Array<string | { id?: string; name?: string }>;
}) {
	const plays: SubmissionPlayEntry[] | undefined = profile.plays?.length
		? profile.plays.map((p) => ({
				year: p.year ?? null,
				title: p.text,
				...(p.playId ? { playId: p.playId } : {}),
				...(p.role?.trim() ? { role: p.role.trim() } : {})
			}))
		: undefined;
	const extraSocials = profile.socials
		?.filter((s) => !['instagram', 'facebook', 'youtube'].includes(s.network))
		.map((s) => ({ network: s.network, url: s.url }));
	const masters = (profile.masters ?? []).map((m) =>
		typeof m === 'string' ? { id: m, name: '' } : { ...(m.id ? { id: m.id } : {}), name: m.name ?? '' }
	);
	const teachers = mapTeachersPrefill(profile.teachers, masters);
	return {
		bio: profile.bio?.length ? profile.bio.join('\n') : undefined,
		plays,
		teachers: teachers.length ? teachers : undefined,
		instagram: profile.socials?.find((s) => s.network === 'instagram')?.url,
		facebook: profile.socials?.find((s) => s.network === 'facebook')?.url,
		youtube: profile.socials?.find((s) => s.network === 'youtube')?.url,
		extraSocials: extraSocials?.length ? extraSocials : undefined
	};
}

/**
 * Завантажує розширений профіль випускника/учня та повертає дані для автозаповнення анкети.
 */
export async function loadPersonProfilePrefill(
	person: GraduateIndexEntry,
	_variant: SubmissionVariant
) {
	if (!hasProfile(person)) return null;
	const addr = graduateAddress(person);
	await ensureGraduateProfile(addr);
	const profile = cachedGraduateProfile(addr);
	return profile ? extractProfilePrefill(profile) : null;
}
