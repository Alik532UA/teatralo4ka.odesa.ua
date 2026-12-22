import type { GraduateSubmission, SubmissionVariant } from '#lib/schemas/submissions';
import type { QuestionnaireForm } from '#lib/controllers/questionnaire.svelte';
import { getPeopleByVariant, parseDraftJson } from './questionnaireHelpers';
import { buildExistingAvatarDecisions } from './questionnairePrefill';

export const STR_DRAFT_FIELDS = [
	'name', 'nickname', 'contact', 'instagram', 'facebook', 'youtube',
	'photoUrl', 'playsRaw', 'bio', 'extra', 'applicantNote', 'rawText'
] as const;
export const ARR_DRAFT_FIELDS = [
	'extraSocials', 'extraAvatars', 'galleryPhotos', 'groups', 'masters', 'teachers', 'plays'
] as const;

/** Повернути в форму те, що людина встигла заповнити до перезавантаження. */
export function restoreQuestionnaireDraft(
	form: QuestionnaireForm,
	raw: string | null,
	variant: SubmissionVariant
) {
	const d = parseDraftJson(raw) as Partial<GraduateSubmission> | null;
	if (!d) return;
	if (d.existingGraduateId) {
		form.existingGraduateId = d.existingGraduateId;
		const found = getPeopleByVariant(variant).find((p) => p.id === d.existingGraduateId);
		if (found) {
			form.existingHasPhoto = Boolean(found.hasPhoto);
			form.existingAvatarActions = d.existingAvatarActions?.length
				? d.existingAvatarActions
				: buildExistingAvatarDecisions(found);
		}
	}
	if (d.existingAvatarActions?.length && !form.existingAvatarActions.length) {
		form.existingAvatarActions = d.existingAvatarActions;
	}
	if (d.departments?.length) form.departments = d.departments;
	if (d.graduationYear !== undefined) form.graduationYear = d.graduationYear ?? null;
	if (d.enrollmentYear !== undefined) form.enrollmentYear = d.enrollmentYear ?? null;
	if (d.avatarViaMessenger) form.avatarViaMessenger = d.avatarViaMessenger;
	form.consentSelf = d.consentSelf === true;
	form.consentParents = d.consentParents === true;
	for (const k of STR_DRAFT_FIELDS) { if (d[k]) form[k] = d[k] as never; }
	for (const k of ARR_DRAFT_FIELDS) { if (d[k]) form[k] = d[k] as never; }
}
