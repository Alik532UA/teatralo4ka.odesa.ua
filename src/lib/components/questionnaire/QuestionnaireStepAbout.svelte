<script lang="ts">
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
			? 'Розкажіть трохи про себе...'
			: graduationYear !== null && graduationYear < currentYear - 1
				? 'Розкажіть про навчання, творчий шлях, театр чи проєкти після випуску...'
				: 'Ну майже резюме. Якщо ви тільки випустились, можна пропустити.'
	);
</script>

<section class="gq__card gq__card--about" data-testid="gq-step-6-section">
	<div class="gq__field">
		<label for="gq-bio"><FileText size={15} aria-hidden="true" /><span>{#if variant === 'student'}Про себе:{:else}<span class="gq__phrase">«Про себе» та</span> <span class="gq__phrase">«Життя після випуску»</span>{/if}</span></label>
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
		<label for="gq-extra"><FolderPlus size={15} aria-hidden="true" /><span>Додатково</span></label>
		<textarea
			id="gq-extra"
			maxlength="3000"
			bind:value={extra}
			rows="2"
			placeholder="YouTube проєкт, картинна галерея чи будь-що, чим хочеться поділитися"
			class="gq__input gq__textarea"
			data-testid="gq-extra-input"
		></textarea>
	</div>
	<div class="gq__field">
		<label for="gq-applicant-note"><MessageSquareText size={15} aria-hidden="true" /><span>Примітка для модератора</span></label>
		<textarea
			id="gq-applicant-note"
			maxlength={MAX_APPLICANT_NOTE_LENGTH}
			bind:value={applicantNote}
			rows="2"
			placeholder="Уточнення щодо навчання, посилань чи побажання для модератора (на сайт не публікується)"
			class="gq__input gq__textarea"
			data-testid="gq-applicant-note-input"
		></textarea>
	</div>
</section>
