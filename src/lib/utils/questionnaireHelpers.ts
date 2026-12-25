import { withoutMasterDuplicates } from '#lib/utils/teacherSubjects';
import { GRADUATES, STUDENTS, getGraduationYears, type GraduateIndexEntry } from '#lib/data/graduates';
import { MASTERS } from '#lib/data/masters';
import type {
	GraduateSubmission,
	SubmissionDepartment,
	SubmissionExistingAvatarDecision,
	SubmissionMasterEntry,
	SubmissionPlayEntry,
	SubmissionSocialEntry,
	SubmissionTeacherEntry,
	SubmissionVariant
} from '#lib/schemas/submissions';

export {
	suggestGroups,
	suggestMasters,
	suggestNickname,
	suggestPlays,
	suggestTeachers
} from './questionnaireSuggestions';
import {
	validateStep,
	type ValidationPayload
} from './questionnaireValidation';

export {
	getEnrollmentYearError,
	getNicknameError,
	isPrimaryAvatarRequired,
	validateStep,
	validateStructuredForm,
	type ValidationPayload
} from './questionnaireValidation';

export interface StepReadyState {
	existingGraduateId?: string;
	groups?: string[];
	masters?: unknown[];
	teachers?: unknown[];
	plays?: unknown[];
	playsRaw?: string;
	pendingStep4?: string | null;
	pendingStep5?: string | null;
}

export function isStepReadyForNext(
	stepNum: number,
	data: ValidationPayload,
	state: StepReadyState
): boolean {
	if (stepNum === 1) {
		return data.variant === 'graduate'
			? data.graduationYear !== null || state.existingGraduateId !== undefined
			: true;
	}
	if (stepNum === 2 || stepNum === 3) return validateStep(stepNum, data) === null;
	if (stepNum === 4) {
		return Boolean(
			(state.groups?.length || state.masters?.length || state.teachers?.length) && !state.pendingStep4
		);
	}
	if (stepNum === 5) {
		return Boolean((state.plays?.length || state.playsRaw?.trim()) && !state.pendingStep5);
	}
	return true;
}

export function getPeopleByVariant(variant: SubmissionVariant): readonly GraduateIndexEntry[] {
	return variant === 'student' ? STUDENTS : GRADUATES;
}

export function getAvailableYears(variant: SubmissionVariant): number[] {
	const currentYear = new Date().getFullYear();
	const years = new Set<number>();
	if (variant === 'student') {
		for (let y = currentYear; y >= currentYear - 10; y--) {
			years.add(y);
		}
		for (const person of STUDENTS) {
			for (const y of person.enrollmentYears ?? []) years.add(y);
		}
	} else {
		for (let y = currentYear; y >= 1996; y--) {
			years.add(y);
		}
		for (const person of GRADUATES) {
			for (const y of getGraduationYears(person)) years.add(y);
		}
	}
	return [...years].sort((a, b) => b - a);
}

export function filterPeopleForStep(
	variant: SubmissionVariant,
	year: number | null,
	query: string,
	orderWeights?: ReadonlyMap<string, number>
): GraduateIndexEntry[] {
	const q = query.trim().toLowerCase();
	const source = getPeopleByVariant(variant);
	const filtered = source.filter((person) => {
		if (variant === 'graduate' && year !== null && !getGraduationYears(person).includes(year)) {
			return false;
		}
		if (variant === 'student' && year !== null && !person.enrollmentYears?.includes(year)) {
			return false;
		}
		if (!q) return true;
		return (
			person.name.toLowerCase().includes(q) ||
			person.slug.toLowerCase().includes(q)
		);
	});
	const sorted = filtered.sort((a, b) => {
		const photoDiff = Number(Boolean(b.hasPhoto)) - Number(Boolean(a.hasPhoto));
		if (photoDiff !== 0) return photoDiff;
		if (orderWeights) {
			return (orderWeights.get(a.id) ?? 0) - (orderWeights.get(b.id) ?? 0);
		}
		return 0;
	});
	return sorted.slice(0, year !== null ? 80 : 24);
}

export function getMasterAvatar(id?: string, name?: string): string | undefined {
	const cleanName = name?.trim().toLowerCase();
	return MASTERS.find(
		(m) => (id && m.id === id) || (cleanName && m.fullName.toLowerCase() === cleanName)
	)?.photo;
}

export function parseDraftJson(raw: string | null) {
	if (!raw) return null;
	try {
		return JSON.parse(raw) as Record<string, unknown>;
	} catch {
		return null;
	}
}

export interface QuestionnaireFormInput {
	variant: SubmissionVariant;
	mode: 'step' | 'full' | 'text';
	rawText: string;
	existingGraduateId?: string;
	name: string;
	departments: SubmissionDepartment[];
	graduationYear: number | null;
	enrollmentYear: number | null;
	facebook: string;
	instagram: string;
	youtube: string;
	extraSocials: SubmissionSocialEntry[];
	photoUrl: string;
	avatarViaMessenger: boolean;
	existingAvatarActions?: SubmissionExistingAvatarDecision[];
	extraAvatars: string[];
	galleryPhotos: string[];
	contact: string;
	nickname: string;
	plays: SubmissionPlayEntry[];
	playsRaw: string;
	bio: string;
	groups: string[];
	masters: SubmissionMasterEntry[];
	teachers: SubmissionTeacherEntry[];
	extra: string;
	applicantNote: string;
	consentSelf?: boolean;
	consentParents?: boolean;
}

export function buildSubmissionPayload(
	f: QuestionnaireFormInput
): Omit<GraduateSubmission, 'id' | 'status' | 'createdAt' | 'updatedAt'> {
	return {
		variant: f.variant,
		mode: f.mode,
		rawText: f.mode === 'text' ? f.rawText.trim() || undefined : undefined,
		existingGraduateId: f.existingGraduateId,
		name: f.name.trim(),
		departments: f.departments,
		graduationYear: f.variant === 'graduate' ? f.graduationYear : null,
		enrollmentYear: f.enrollmentYear,
		facebook: f.facebook.trim() || undefined,
		instagram: f.instagram.trim() || undefined,
		youtube: f.youtube.trim() || undefined,
		extraSocials: f.extraSocials.length ? f.extraSocials : undefined,
		photoUrl: f.avatarViaMessenger ? undefined : f.photoUrl.trim() || undefined,
		avatarViaMessenger: f.avatarViaMessenger || undefined,
		existingAvatarActions: f.existingAvatarActions?.length ? f.existingAvatarActions : undefined,
		extraAvatars: f.extraAvatars.length ? f.extraAvatars : undefined,
		galleryPhotos: f.galleryPhotos.length ? f.galleryPhotos : undefined,
		contact: f.contact.trim() || undefined,
		nickname: f.nickname.trim().replace(/^[/ @]+/, '').toLowerCase() || undefined,
		plays: f.plays.length ? f.plays : undefined,
		playsRaw: f.playsRaw.trim() || undefined,
		bio: f.bio.trim() || undefined,
		groups: f.groups.length ? f.groups : undefined,
		masters: f.masters.length ? f.masters : undefined,
		teachers: f.teachers.length ? withoutMasterDuplicates(f.teachers, f.masters) : undefined,
		extra: f.extra.trim() || undefined,
		consentSelf: f.variant === 'student' ? f.consentSelf : undefined,
		consentParents: f.variant === 'student' ? f.consentParents : undefined,
		applicantNote: f.applicantNote.trim() || undefined
	};
}

