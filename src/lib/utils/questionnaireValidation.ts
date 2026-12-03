import { get } from 'svelte/store';
import { t } from 'svelte-i18n';
import {
	ENROLLMENT_YEAR_MIN,
	GRADUATION_YEAR_MIN,
	MAX_APPLICANT_NOTE_LENGTH,
	MAX_ENROLLMENT_SPAN,
	MAX_EXTRA_AVATARS,
	MAX_EXTRA_SOCIALS,
	MAX_GALLERY_PHOTOS,
	MAX_GROUPS,
	MAX_MASTERS,
	MAX_PLAYS,
	MAX_TEACHERS,
	MAX_URL_LENGTH,
	PLAY_YEAR_MIN,
	SCHEMA_YEAR_MAX,
	type GraduateSubmission,
	type SubmissionVariant
} from '#lib/schemas/submissions';

export interface QuestionnaireFormValidationInput {
	variant: SubmissionVariant;
	name: string;
	departments: GraduateSubmission['departments'];
	graduationYear: number | null;
	enrollmentYear: number | null;
	nickname: string;
	photoUrl: string;
	avatarViaMessenger: boolean;
	existingAvatarActions?: GraduateSubmission['existingAvatarActions'];
	existingHasPhoto?: boolean;
	groups?: string[];
	masters?: GraduateSubmission['masters'];
	teachers?: GraduateSubmission['teachers'];
	plays?: GraduateSubmission['plays'];
	playsRaw?: string;
	bio?: string;
	extra?: string;
	applicantNote?: string;
}

export type ValidationPayload = Pick<
	GraduateSubmission,
	| 'name'
	| 'departments'
	| 'graduationYear'
	| 'enrollmentYear'
	| 'nickname'
	| 'variant'
	| 'photoUrl'
	| 'avatarViaMessenger'
	| 'existingAvatarActions'
	| 'facebook'
	| 'instagram'
	| 'youtube'
	| 'contact'
	| 'extraSocials'
	| 'extraAvatars'
	| 'galleryPhotos'
> & { existingHasPhoto?: boolean };

const msg = (k: string, values?: Record<string, string | number>) =>
	get(t)(`questionnaire.val.${k}`, values ? { values } : undefined);

export function getEnrollmentYearError(
	variant: SubmissionVariant,
	enrollmentYear: number | null | undefined,
	graduationYear: number | null | undefined
): string | null {
	if (enrollmentYear == null) return null;
	if (!Number.isInteger(enrollmentYear)) {
		return msg('enrollInt');
	}
	const maxYear = new Date().getFullYear();
	if (enrollmentYear > maxYear) {
		return msg('enrollMax', { maxYear });
	}
	if (variant === 'graduate' && graduationYear != null) {
		if (enrollmentYear >= graduationYear) {
			return msg('enrollBeforeGrad', { gradYear: graduationYear });
		}
		if (graduationYear - enrollmentYear > MAX_ENROLLMENT_SPAN) {
			return msg('enrollSpan', { span: MAX_ENROLLMENT_SPAN, minGradYear: graduationYear - MAX_ENROLLMENT_SPAN });
		}
		return null;
	}
	const minYear = maxYear - MAX_ENROLLMENT_SPAN;
	if (enrollmentYear < (variant === 'student' ? minYear : ENROLLMENT_YEAR_MIN)) {
		return variant === 'student'
			? msg('enrollStudentMin', { minYear })
			: msg('enrollMin', { minYear: ENROLLMENT_YEAR_MIN });
	}
	return null;
}

export function getNicknameError(nickname: string | undefined): string | null {
	const clean = (nickname ?? '').trim().replace(/^[/ @]+/, '');
	if (!clean) return null;
	if (!/^[a-z0-9_-]{2,80}$/.test(clean)) {
		return msg('nicknameFormat');
	}
	return null;
}

export function isPrimaryAvatarRequired(data: ValidationPayload): boolean {
	if (data.photoUrl?.trim() || data.avatarViaMessenger) return false;
	const primary = data.existingAvatarActions?.find((a) => a.isPrimary);
	if (primary) return primary.action === 'replace';
	return !data.existingHasPhoto;
}

export function validateStep(
	step: number,
	data: ValidationPayload
): { message: string; step: 2 | 3 } | null {
	if (step === 2) {
		const trimmedName = data.name.trim();
		if (trimmedName.length < 2) {
			return { message: msg('nameMin'), step: 2 };
		}
		if (trimmedName.length > 160) {
			return { message: msg('nameMax'), step: 2 };
		}
		if (data.departments.length === 0) {
			return { message: msg('deptRequired'), step: 2 };
		}
		if (
			data.departments.includes('vocal') &&
			(data.variant === 'student' || (data.graduationYear != null && data.graduationYear > 2006))
		) {
			return { message: msg('vocalLimit'), step: 2 };
		}
		const maxGradYear = new Date().getFullYear() + 1;
		if (
			data.variant === 'graduate' &&
			(data.graduationYear == null ||
				!Number.isInteger(data.graduationYear) ||
				data.graduationYear < GRADUATION_YEAR_MIN ||
				data.graduationYear > maxGradYear)
		) {
			return { message: msg('gradYearRange', { minYear: GRADUATION_YEAR_MIN, maxYear: maxGradYear }), step: 2 };
		}
		const nickErr = getNicknameError(data.nickname);
		if (nickErr) return { message: nickErr, step: 2 };
		const enrollErr = getEnrollmentYearError(data.variant, data.enrollmentYear, data.graduationYear);
		if (enrollErr) return { message: enrollErr, step: 2 };
		if ((data.contact?.trim().length ?? 0) > 120) {
			return { message: msg('contactMax'), step: 2 };
		}
		for (const [label, val] of [
			['Instagram', data.instagram],
			['Facebook', data.facebook],
			['YouTube', data.youtube]
		] as const) {
			if ((val?.trim().length ?? 0) > MAX_URL_LENGTH) {
				return { message: msg('socialUrlMax', { label, max: MAX_URL_LENGTH }), step: 2 };
			}
		}
		if ((data.extraSocials?.length ?? 0) > MAX_EXTRA_SOCIALS) {
			return { message: msg('extraSocialsCount', { max: MAX_EXTRA_SOCIALS }), step: 2 };
		}
		const badExtraSocial = data.extraSocials?.find(
			(s) => s.network.trim().length > 60 || s.url.trim().length > MAX_URL_LENGTH
		);
		if (badExtraSocial) {
			return { message: msg('extraSocialsFields', { max: MAX_URL_LENGTH }), step: 2 };
		}
	}
	if (step === 3) {
		if (isPrimaryAvatarRequired(data)) {
			return { message: msg('avatarRequired'), step: 3 };
		}
		if ((data.photoUrl?.trim().length ?? 0) > MAX_URL_LENGTH) {
			return { message: msg('avatarMax', { max: MAX_URL_LENGTH }), step: 3 };
		}
		const missingExtraReplacement = data.existingAvatarActions?.some(
			(a) => !a.isPrimary && a.action === 'replace' && !a.replacementUrl?.trim() && !data.avatarViaMessenger
		);
		if (missingExtraReplacement) {
			return { message: msg('replaceUrlRequired'), step: 3 };
		}
		if (data.existingAvatarActions?.some((a) => (a.replacementUrl?.trim().length ?? 0) > MAX_URL_LENGTH)) {
			return { message: msg('replaceUrlMax', { max: MAX_URL_LENGTH }), step: 3 };
		}
		if ((data.extraAvatars?.length ?? 0) > MAX_EXTRA_AVATARS || data.extraAvatars?.some((u) => u.trim().length > MAX_URL_LENGTH)) {
			return { message: msg('extraAvatarsMax', { max: MAX_EXTRA_AVATARS, maxUrl: MAX_URL_LENGTH }), step: 3 };
		}
		if ((data.galleryPhotos?.length ?? 0) > MAX_GALLERY_PHOTOS || data.galleryPhotos?.some((u) => u.trim().length > MAX_URL_LENGTH)) {
			return { message: msg('galleryMax', { max: MAX_GALLERY_PHOTOS, maxUrl: MAX_URL_LENGTH }), step: 3 };
		}
	}
	return null;
}

export function validateStructuredForm(
	data: ValidationPayload,
	fullInput?: Pick<
		QuestionnaireFormValidationInput,
		'groups' | 'masters' | 'teachers' | 'plays' | 'playsRaw' | 'bio' | 'extra' | 'applicantNote'
	>
): { message: string; step: 2 | 3 | 4 | 5 | 6 } | null {
	const baseErr = validateStep(2, data) ?? validateStep(3, data);
	if (baseErr) return baseErr;
	if (!fullInput) return null;

	if ((fullInput.groups?.length ?? 0) > MAX_GROUPS || fullInput.groups?.some((g) => g.trim().length > 160)) {
		return { message: msg('groupsMax', { max: MAX_GROUPS }), step: 4 };
	}
	if ((fullInput.masters?.length ?? 0) > MAX_MASTERS || fullInput.masters?.some((m) => m.name.trim().length > 160)) {
		return { message: msg('mastersMax', { max: MAX_MASTERS }), step: 4 };
	}
	if (
		(fullInput.teachers?.length ?? 0) > MAX_TEACHERS ||
		fullInput.teachers?.some((t) => t.name.trim().length > 160 || (t.subject?.trim().length ?? 0) > 160)
	) {
		return { message: msg('teachersMax', { max: MAX_TEACHERS }), step: 4 };
	}
	if (
		(fullInput.plays?.length ?? 0) > MAX_PLAYS ||
		fullInput.plays?.some((p) => p.title.trim().length > 240 || (p.role?.trim().length ?? 0) > 240)
	) {
		return { message: msg('playsMax', { max: MAX_PLAYS }), step: 5 };
	}
	const badPlayYear = fullInput.plays?.find(
		(p) => p.year != null && (!Number.isInteger(p.year) || p.year < PLAY_YEAR_MIN || p.year > SCHEMA_YEAR_MAX)
	);
	if (badPlayYear) {
		return { message: msg('playYearRange', { title: badPlayYear.title, minYear: PLAY_YEAR_MIN, maxYear: SCHEMA_YEAR_MAX }), step: 5 };
	}
	if ((fullInput.playsRaw?.trim().length ?? 0) > 4000) {
		return { message: msg('playsRawMax'), step: 5 };
	}
	if ((fullInput.bio?.trim().length ?? 0) > 4000) {
		return { message: msg('bioMax'), step: 6 };
	}
	if ((fullInput.extra?.trim().length ?? 0) > 3000) {
		return { message: msg('extraMax'), step: 6 };
	}
	if ((fullInput.applicantNote?.trim().length ?? 0) > MAX_APPLICANT_NOTE_LENGTH) {
		return { message: msg('applicantNoteMax', { max: MAX_APPLICANT_NOTE_LENGTH }), step: 6 };
	}
	return null;
}
