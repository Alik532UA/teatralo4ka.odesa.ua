import { ZodError } from 'zod';
import { toast } from './toast.svelte';
import type { GraduateIndexEntry } from '$lib/data/graduates';
import type {
	GraduateSubmission,
	SubmissionDepartment,
	SubmissionExistingAvatarDecision,
	SubmissionMasterEntry,
	SubmissionPlayEntry,
	SubmissionSocialEntry,
	SubmissionTeacherEntry,
	SubmissionVariant
} from '$lib/schemas/submissions';
import {
	extractNameFromRawText,
	formatSubmissionAsText,
	submitQuestionnaire
} from '$lib/services/submissions';
import {
	buildSubmissionPayload,
	getPeopleByVariant,
	parseDraftJson,
	validateStep,
	validateStructuredForm
} from '$lib/utils/questionnaireHelpers';
import {
	buildExistingAvatarDecisions,
	extractIndexPrefill,
	loadPersonProfilePrefill
} from '$lib/utils/questionnairePrefill';
import type { QuestionnaireMode } from '$lib/components/questionnaire/QuestionnaireModeTabs.svelte';
import type { StepNum } from '$lib/components/questionnaire/QuestionnaireStepper.svelte';

/**
 * Стан та бізнес-логіка багатокрокової анкети випускника / учня.
 */
export class QuestionnaireForm {
	mode = $state<QuestionnaireMode>('step');
	step = $state<StepNum>(1);
	existingGraduateId = $state<string | undefined>(undefined);
	existingHasPhoto = $state(false);
	name = $state('');
	departments = $state<SubmissionDepartment[]>(['theatre']);
	graduationYear = $state<number | null>(null);
	enrollmentYear = $state<number | null>(null);
	nickname = $state('');
	contact = $state('');
	instagram = $state('');
	facebook = $state('');
	youtube = $state('');
	extraSocials = $state<SubmissionSocialEntry[]>([]);
	photoUrl = $state('');
	avatarViaMessenger = $state(false);
	existingAvatarActions = $state<SubmissionExistingAvatarDecision[]>([]);
	extraAvatars = $state<string[]>([]);
	galleryPhotos = $state<string[]>([]);
	groups = $state<string[]>([]);
	masters = $state<SubmissionMasterEntry[]>([]);
	teachers = $state<SubmissionTeacherEntry[]>([]);
	plays = $state<SubmissionPlayEntry[]>([]);
	playsRaw = $state('');
	bio = $state('');
	extra = $state('');
	applicantNote = $state('');
	rawText = $state('');
	personQuery = $state('');
	pendingStep4 = $state<string | null>(null);
	pendingStep5 = $state<string | null>(null);
	loadingProfile = $state(false);
	submitting = $state(false);
	submitted = $state(false);
	errorMsg = $state('');
	private profileLoadSeq = 0;
	private lastGeneratedRawText = '';

	resetPersonFields() {
		this.existingHasPhoto = false;
		this.existingAvatarActions = [];
		this.name = ''; this.nickname = ''; this.contact = '';
		this.instagram = ''; this.facebook = ''; this.youtube = '';
		this.photoUrl = ''; this.playsRaw = '';
		this.bio = ''; this.extra = ''; this.applicantNote = '';
		this.rawText = ''; this.lastGeneratedRawText = '';
		this.avatarViaMessenger = false;
		this.departments = ['theatre'];
		this.extraSocials = []; this.extraAvatars = []; this.galleryPhotos = [];
		this.groups = []; this.masters = []; this.teachers = []; this.plays = [];
	}

	buildPayload(variant: SubmissionVariant) {
		return buildSubmissionPayload(this.formInput(variant));
	}

	private formInput(variant: SubmissionVariant) {
		return {
			variant, mode: this.mode, rawText: this.rawText, existingGraduateId: this.existingGraduateId,
			name: this.name, departments: this.departments,
			graduationYear: this.graduationYear, enrollmentYear: this.enrollmentYear,
			facebook: this.facebook, instagram: this.instagram, youtube: this.youtube,
			extraSocials: this.extraSocials, photoUrl: this.photoUrl,
			avatarViaMessenger: this.avatarViaMessenger, existingAvatarActions: this.existingAvatarActions,
			extraAvatars: this.extraAvatars, galleryPhotos: this.galleryPhotos,
			contact: this.contact, nickname: this.nickname, plays: this.plays, playsRaw: this.playsRaw,
			bio: this.bio, groups: this.groups, masters: this.masters, teachers: this.teachers,
			extra: this.extra, applicantNote: this.applicantNote
		};
	}

	restoreDraft(raw: string | null, variant: SubmissionVariant = 'graduate') {
		const d = parseDraftJson(raw) as Partial<GraduateSubmission> | null;
		if (!d) return;
		if (d.existingGraduateId) {
			this.existingGraduateId = d.existingGraduateId;
			const found = getPeopleByVariant(variant).find((p) => p.id === d.existingGraduateId);
			if (found) {
				this.existingHasPhoto = Boolean(found.hasPhoto);
				this.existingAvatarActions = d.existingAvatarActions?.length
					? d.existingAvatarActions
					: buildExistingAvatarDecisions(found);
			}
		}
		if (d.existingAvatarActions?.length && !this.existingAvatarActions.length) {
			this.existingAvatarActions = d.existingAvatarActions;
		}
		if (d.departments?.length) this.departments = d.departments;
		if (d.graduationYear !== undefined) this.graduationYear = d.graduationYear ?? null;
		if (d.enrollmentYear !== undefined) this.enrollmentYear = d.enrollmentYear ?? null;
		if (d.name) this.name = d.name; if (d.nickname) this.nickname = d.nickname;
		if (d.contact) this.contact = d.contact; if (d.instagram) this.instagram = d.instagram;
		if (d.facebook) this.facebook = d.facebook; if (d.youtube) this.youtube = d.youtube;
		if (d.extraSocials) this.extraSocials = d.extraSocials; if (d.photoUrl) this.photoUrl = d.photoUrl;
		if (d.avatarViaMessenger) this.avatarViaMessenger = d.avatarViaMessenger;
		if (d.extraAvatars) this.extraAvatars = d.extraAvatars; if (d.galleryPhotos) this.galleryPhotos = d.galleryPhotos;
		if (d.groups) this.groups = d.groups; if (d.masters) this.masters = d.masters;
		if (d.teachers) this.teachers = d.teachers; if (d.plays) this.plays = d.plays;
		if (d.playsRaw) this.playsRaw = d.playsRaw; if (d.bio) this.bio = d.bio;
		if (d.extra) this.extra = d.extra; if (d.applicantNote) this.applicantNote = d.applicantNote;
		if (d.rawText) this.rawText = d.rawText;
	}

	toggleDepartment(dept: SubmissionDepartment) {
		if (this.departments.includes(dept)) {
			if (this.departments.length > 1) {
				this.departments = this.departments.filter((d) => d !== dept);
			}
		} else {
			this.departments = [...this.departments, dept];
		}
	}

	async pickExistingPerson(person: GraduateIndexEntry, variant: SubmissionVariant) {
		const pre = extractIndexPrefill(person, variant);
		this.resetPersonFields();
		this.existingGraduateId = pre.existingGraduateId;
		this.existingHasPhoto = pre.hasPhoto;
		this.existingAvatarActions = pre.existingAvatarActions;
		this.name = pre.name;
		this.graduationYear = variant === 'graduate' ? (pre.graduationYear ?? null) : null;
		this.enrollmentYear = pre.enrollmentYear ?? null;
		if (pre.departments) this.departments = pre.departments;
		if (pre.nickname) this.nickname = pre.nickname;
		this.groups = pre.groups;
		this.masters = pre.masters;
		this.teachers = pre.teachers;
		const seq = ++this.profileLoadSeq;
		this.loadingProfile = true;
		try {
			const p = await loadPersonProfilePrefill(person, variant);
			if (seq !== this.profileLoadSeq || !p || this.existingGraduateId !== person.id) return;
			this.bio = p.bio ?? '';
			this.plays = p.plays ?? [];
			if (p.teachers) this.teachers = p.teachers;
			this.instagram = p.instagram ?? '';
			this.facebook = p.facebook ?? '';
			this.youtube = p.youtube ?? '';
			this.extraSocials = p.extraSocials ?? [];
		} finally {
			if (seq === this.profileLoadSeq) {
				this.loadingProfile = false;
				if (this.mode === 'step') this.step = 2;
			}
		}
	}

	startNewPerson() {
		this.profileLoadSeq++;
		this.loadingProfile = false;
		if (this.existingGraduateId !== undefined) {
			const keptGrad = this.graduationYear;
			const keptEnroll = this.enrollmentYear;
			this.resetPersonFields();
			this.graduationYear = keptGrad;
			this.enrollmentYear = keptEnroll;
		}
		this.existingGraduateId = undefined;
		if (this.personQuery.trim() && !this.name.trim()) this.name = this.personQuery.trim();
		if (this.mode === 'step') this.step = 2;
	}

	async copyTemplate(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			toast.success('Шаблон анкети скопійовано в буфер обміну!');
		} catch {
			this.errorMsg = 'Не вдалося скопіювати автоматично — скопіюйте текст з поля нижче.';
		}
	}

	async openMessengerMode(variant: SubmissionVariant) {
		this.errorMsg = '';
		const generated = formatSubmissionAsText({ ...this.buildPayload(variant), mode: 'step' }, variant);
		const trimmed = this.rawText.trim();
		if (!trimmed || trimmed.length < 20 || this.rawText === this.lastGeneratedRawText) {
			this.rawText = generated;
			this.lastGeneratedRawText = generated;
		}
		this.mode = 'text';
		await this.copyTemplate(this.rawText);
	}

	private async sendPayload(
		payload: Parameters<typeof submitQuestionnaire>[0],
		onSuccess: () => void
	) {
		this.submitting = true;
		try {
			await submitQuestionnaire(payload);
			this.submitted = true;
			onSuccess();
		} catch (e) {
			if (e instanceof ZodError) {
				this.errorMsg =
					e.issues[0]?.message || 'Перевірте коректність заповнених полів анкети.';
			} else {
				this.errorMsg = e instanceof Error ? e.message : 'Не вдалося надіслати анкету.';
			}
		} finally {
			this.submitting = false;
		}
	}

	async submitText(variant: SubmissionVariant, onSuccess: () => void) {
		this.errorMsg = '';
		const cleanText = this.rawText.trim();
		if (cleanText.length < 10) {
			this.errorMsg = 'Заповніть текст анкети перед відправкою.';
			return;
		}
		if (cleanText.length > 12000) {
			this.errorMsg = 'Текст анкети не може перевищувати 12000 символів.';
			return;
		}
		await this.sendPayload({
			variant,
			mode: 'text',
			rawText: cleanText,
			...(this.existingGraduateId ? { existingGraduateId: this.existingGraduateId } : {}),
			name: extractNameFromRawText(cleanText),
			departments: this.departments.length ? this.departments : ['theatre']
		}, onSuccess);
	}

	private validationInput(variant: SubmissionVariant) {
		return { ...this.formInput(variant), existingHasPhoto: this.existingHasPhoto };
	}

	private pendingErrorFor(stepNum: number): string | null {
		if (stepNum === 4) return this.pendingStep4;
		if (stepNum === 5) return this.pendingStep5;
		return null;
	}

	goToStep(next: StepNum, variant: SubmissionVariant): boolean {
		this.errorMsg = '';
		if (next > this.step) {
			const input = this.validationInput(variant);
			for (let s = this.step; s < next; s++) {
				const err = validateStep(s, input);
				if (err) {
					this.errorMsg = err.message;
					this.step = err.step;
					return false;
				}
				const pending = this.pendingErrorFor(s);
				if (pending) {
					this.errorMsg = pending;
					this.step = s as StepNum;
					return false;
				}
			}
		}
		this.step = next;
		return true;
	}

	async submitStructured(variant: SubmissionVariant, onSuccess: () => void) {
		this.errorMsg = '';
		const err = validateStructuredForm(this.validationInput(variant), this.formInput(variant));
		if (err) {
			this.errorMsg = err.message;
			if (this.mode === 'step') this.step = err.step;
			return;
		}
		for (const s of [4, 5] as const) {
			const pending = this.pendingErrorFor(s);
			if (pending) {
				this.errorMsg = pending;
				if (this.mode === 'step') this.step = s;
				return;
			}
		}
		await this.sendPayload({ ...this.buildPayload(variant), rawText: undefined }, onSuccess);
	}
}
