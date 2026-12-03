<script lang="ts">
	import { t } from 'svelte-i18n';
	import { FileText, FolderPlus, MessageSquareText } from '@lucide/svelte';
	import { MAX_APPLICANT_NOTE_LENGTH, type SubmissionVariant } from '#lib/schemas/submissions';

	interface Props {
		variant: SubmissionVariant;
		graduationYear?: number | null;
		bio: string;
		extra: string;
		applicantNote: string;
	}

	let {
		variant,
		graduationYear = null,
		bio = $bindable(),
		extra = $bindable(),
		applicantNote = $bindable()
	}: Props = $props();

	const currentYear = new Date().getFullYear();
	const bioPlaceholder = $derived(
		variant === 'student'
			? $t('questionnaire.aboutBioPlaceholderStudent')
			: graduationYear !== null && graduationYear < currentYear - 1
				? $t('questionnaire.aboutBioPlaceholderGrad')
				: $t('questionnaire.aboutBioPlaceholderRecent')
	);
</script>

<section class="gq__card gq__card--about" data-testid="gq-step-6-section">
	<div class="gq__field">
		<label for="gq-bio"><FileText size={15} aria-hidden="true" /><span>{#if variant === 'student'}{$t('questionnaire.aboutBioStudentLabel')}{:else}<span class="gq__phrase">{$t('questionnaire.aboutBioGradLabel1')}</span> <span class="gq__phrase">{$t('questionnaire.aboutBioGradLabel2')}</span>{/if}</span></label>
		<textarea
			id="gq-bio"
			maxlength="4000"
			bind:value={bio}
			rows="2"
			placeholder={bioPlaceholder}
			class="gq__input gq__textarea"
			data-testid="gq-bio-input"
		></textarea>
	</div>
	<div class="gq__field">
		<label for="gq-extra"><FolderPlus size={15} aria-hidden="true" /><span>{$t('questionnaire.aboutExtraLabel')}</span></label>
		<textarea
			id="gq-extra"
			maxlength="3000"
			bind:value={extra}
			rows="2"
			placeholder={$t('questionnaire.aboutExtraPlaceholder')}
			class="gq__input gq__textarea"
			data-testid="gq-extra-input"
		></textarea>
	</div>
	<div class="gq__field">
		<label for="gq-applicant-note"><MessageSquareText size={15} aria-hidden="true" /><span>{$t('questionnaire.aboutNoteLabel')}</span></label>
		<textarea
			id="gq-applicant-note"
			maxlength={MAX_APPLICANT_NOTE_LENGTH}
			bind:value={applicantNote}
			rows="2"
			placeholder={$t('questionnaire.aboutNotePlaceholder')}
			class="gq__input gq__textarea"
			data-testid="gq-applicant-note-input"
		></textarea>
	</div>
</section>
