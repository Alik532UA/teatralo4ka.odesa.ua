<script lang="ts">
	import type { GraduateIndexEntry } from '#lib/data/graduates';
	import type { SubmissionVariant } from '#lib/schemas/submissions';
	import type { QuestionnaireForm } from '#lib/controllers/questionnaire.svelte';
	import type { StepNum } from './QuestionnaireStepper.svelte';
	import QuestionnaireStepBasics from './QuestionnaireStepBasics.svelte';
	import QuestionnaireStepContacts from './QuestionnaireStepContacts.svelte';
	import QuestionnaireStepPhotos from './QuestionnaireStepPhotos.svelte';
	import QuestionnaireStepCreative from './QuestionnaireStepCreative.svelte';
	import QuestionnairePlaysPicker from './QuestionnairePlaysPicker.svelte';
	import QuestionnaireStepAbout from './QuestionnaireStepAbout.svelte';

	interface Props {
		qf: QuestionnaireForm;
		variant: SubmissionVariant;
		stepNum: StepNum;
		yearsList: number[];
		activeYear: number | null;
		matchedPeople: GraduateIndexEntry[];
	}

	let { qf, variant, stepNum, yearsList, activeYear, matchedPeople }: Props = $props();
</script>

{#if stepNum === 1 && variant === 'graduate'}
	<QuestionnaireStepBasics
		{variant}
		{yearsList}
		{activeYear}
		{matchedPeople}
		loadingProfile={qf.loadingProfile}
		existingGraduateId={qf.existingGraduateId}
		bind:personQuery={qf.personQuery}
		onSelectYear={(y) => (qf.graduationYear = y)}
		onPickPerson={(p) => qf.pickExistingPerson(p, variant)}
		onClearPerson={() => qf.startNewPerson()}
	/>
{:else if stepNum === 2}
	<QuestionnaireStepContacts
		{variant}
		bind:name={qf.name}
		bind:nickname={qf.nickname}
		departments={qf.departments}
		bind:graduationYear={qf.graduationYear}
		bind:enrollmentYear={qf.enrollmentYear}
		bind:contact={qf.contact}
		bind:instagram={qf.instagram}
		bind:facebook={qf.facebook}
		bind:youtube={qf.youtube}
		bind:extraSocials={qf.extraSocials}
		onToggleDept={(d) => qf.toggleDepartment(d)}
		{matchedPeople}
		existingGraduateId={qf.existingGraduateId}
		loadingProfile={qf.loadingProfile}
		bind:personQuery={qf.personQuery}
		onPickPerson={(p) => qf.pickExistingPerson(p, variant)}
		onClearPerson={() => qf.startNewPerson()}
	/>
{:else if stepNum === 3}
	<QuestionnaireStepPhotos
		{variant}
		existingHasPhoto={qf.existingHasPhoto}
		bind:existingAvatarActions={qf.existingAvatarActions}
		bind:photoUrl={qf.photoUrl}
		bind:avatarViaMessenger={qf.avatarViaMessenger}
		bind:extraAvatars={qf.extraAvatars}
		bind:galleryPhotos={qf.galleryPhotos}
	/>
{:else if stepNum === 4}
	<QuestionnaireStepCreative
		{variant}
		{activeYear}
		departments={qf.departments}
		groups={qf.groups}
		masters={qf.masters}
		teachers={qf.teachers}
		onGroupsChange={(g) => (qf.groups = g)}
		onMastersChange={(m) => (qf.masters = m)}
		onTeachersChange={(t) => (qf.teachers = t)}
		onPendingChange={(msg) => (qf.pendingStep4 = msg)}
	/>
{:else if stepNum === 5}
	<QuestionnairePlaysPicker
		{variant}
		{activeYear}
		groups={qf.groups}
		masters={qf.masters}
		plays={qf.plays}
		bind:playsRaw={qf.playsRaw}
		onPlaysChange={(p) => (qf.plays = p)}
		onPendingChange={(msg) => (qf.pendingStep5 = msg)}
	/>
{:else if stepNum === 6}
	<QuestionnaireStepAbout
		{variant}
		graduationYear={qf.graduationYear}
		bind:bio={qf.bio}
		bind:extra={qf.extra}
		bind:applicantNote={qf.applicantNote}
	/>
{/if}
