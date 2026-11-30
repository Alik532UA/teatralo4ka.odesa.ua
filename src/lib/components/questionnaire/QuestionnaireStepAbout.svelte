<script lang="ts">
	import { FileText, FolderPlus } from 'lucide-svelte';
	import type { SubmissionVariant } from '$lib/schemas/submissions';

	interface Props {
		variant: SubmissionVariant;
		graduationYear?: number | null;
		bio: string;
		extra: string;
	}

	let {
		variant,
		graduationYear = null,
		bio = $bindable(),
		extra = $bindable()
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

<section class="gq__card" data-testid="gq-step-6-section">
	<div class="gq__field">
		<label for="gq-bio"><FileText size={15} aria-hidden="true" /><span>{variant === 'student' ? 'Про себе:' : '«Про себе» та «Життя після випуску»'}</span></label>
		<textarea
			id="gq-bio"
			maxlength="4000"
			bind:value={bio}
			rows="4"
			placeholder={bioPlaceholder}
			class="gq__input"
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
			class="gq__input"
		></textarea>
	</div>
</section>
