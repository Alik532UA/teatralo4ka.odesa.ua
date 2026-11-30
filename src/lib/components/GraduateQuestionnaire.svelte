<script lang="ts">
	import { browser } from '$app/environment';
	import './questionnaire/questionnaire.css';
	import QuestionnaireStepBasics from './questionnaire/QuestionnaireStepBasics.svelte';
	import QuestionnaireStepContacts from './questionnaire/QuestionnaireStepContacts.svelte';
	import QuestionnaireStepPhotos from './questionnaire/QuestionnaireStepPhotos.svelte';
	import QuestionnaireStepCreative from './questionnaire/QuestionnaireStepCreative.svelte';
	import QuestionnairePlaysPicker from './questionnaire/QuestionnairePlaysPicker.svelte';
	import QuestionnaireStepAbout from './questionnaire/QuestionnaireStepAbout.svelte';
	import QuestionnaireMessengerTab from './questionnaire/QuestionnaireMessengerTab.svelte';
	import QuestionnaireSuccess from './questionnaire/QuestionnaireSuccess.svelte';
	import QuestionnaireBottomNav from './questionnaire/QuestionnaireBottomNav.svelte';
	import QuestionnaireStepper, { type StepNum } from './questionnaire/QuestionnaireStepper.svelte';
	import QuestionnaireModeTabs, { type QuestionnaireMode } from './questionnaire/QuestionnaireModeTabs.svelte';
	import { QuestionnaireForm } from '$lib/controllers/questionnaire.svelte';
	import type { SubmissionVariant } from '$lib/schemas/submissions';
	import { storage } from '$lib/services/storage';
	import { formatSubmissionAsText } from '$lib/services/submissions';
	import { filterPeopleForStep, getAvailableYears } from '$lib/utils/questionnaireHelpers';

	interface Props {
		variant?: SubmissionVariant;
		fallbackFormUrl: string;
		onclose?: () => void;
		showFooterNote?: boolean;
		showTopbar?: boolean;
		mode?: QuestionnaireMode;
	}

	let {
		variant = 'graduate',
		fallbackFormUrl,
		onclose,
		showFooterNote = true,
		showTopbar = true,
		mode = $bindable<QuestionnaireMode>('step')
	}: Props = $props();

	const qf = new QuestionnaireForm();
	const DRAFT_KEY = $derived(`questionnaire_draft_${variant}`);
	const yearsList = $derived(getAvailableYears(variant));
	const activeYear = $derived(variant === 'graduate' ? qf.graduationYear : qf.enrollmentYear);
	const matchedPeople = $derived(filterPeopleForStep(variant, activeYear, qf.personQuery));
	const STEP_LABELS: ReadonlyArray<readonly [StepNum, string]> = $derived([
		[1, variant === 'student' ? '1. Вступ' : '1. Випуск'],
		[2, '2. Контакти'],
		[3, '3. Фото'],
		[4, '4. Група'],
		[5, '5. Вистави'],
		[6, '6. Про себе']
	]);

	let restoredDraft = $state(false);

	$effect(() => {
		qf.mode = mode;
	});

	$effect(() => {
		if (!browser || restoredDraft) return;
		restoredDraft = true;
		qf.restoreDraft(storage.get(DRAFT_KEY), variant);
	});

	$effect(() => {
		if (!browser || !restoredDraft || qf.submitted) return;
		storage.set(DRAFT_KEY, JSON.stringify(qf.buildPayload(variant)));
	});

	$effect(() => {
		const invalidVocal =
			variant === 'student' || (qf.graduationYear !== null && qf.graduationYear > 2006);
		if (invalidVocal && qf.departments.includes('vocal')) {
			const next = qf.departments.filter((d) => d !== 'vocal');
			qf.departments = next.length ? next : ['theatre'];
		}
	});

	export async function openMessengerMode() {
		await qf.openMessengerMode(variant);
		mode = qf.mode;
	}

	function selectMode(next: Exclude<QuestionnaireMode, 'text'>) {
		mode = next;
		qf.mode = next;
	}

	const clearDraft = () => browser && storage.remove(DRAFT_KEY);
</script>

<div class="gq" data-testid="graduate-questionnaire-panel">
	{#if showTopbar}
		<div class="gq__topbar">
			<QuestionnaireModeTabs mode={qf.mode} onSelectMode={selectMode} onOpenMessenger={openMessengerMode} />
		</div>
	{/if}

	{#if qf.errorMsg}<div class="gq__error" role="alert" data-testid="gq-error">{qf.errorMsg}</div>{/if}

	{#if qf.submitted}
		<QuestionnaireSuccess
			{variant}
			onCopyText={() => qf.copyTemplate(formatSubmissionAsText(qf.buildPayload(variant), variant))}
			onReset={() => { qf.submitted = false; qf.step = 1; }}
			{onclose}
		/>
	{:else if qf.mode === 'text'}
		<QuestionnaireMessengerTab
			bind:rawText={qf.rawText}
			submitting={qf.submitting}
			onCopyAgain={() => qf.copyTemplate(qf.rawText)}
			onSubmitText={() => qf.submitText(variant, clearDraft)}
		/>
	{:else}
		{#if qf.mode === 'step'}
			<QuestionnaireStepper labels={STEP_LABELS} step={qf.step} onSelect={(s) => qf.goToStep(s, variant)} />
		{/if}

		{#if qf.mode === 'full' || qf.step === 1}
			<QuestionnaireStepBasics
				{variant}
				{yearsList}
				{activeYear}
				{matchedPeople}
				loadingProfile={qf.loadingProfile}
				existingGraduateId={qf.existingGraduateId}
				bind:personQuery={qf.personQuery}
				onSelectYear={(y) => (variant === 'graduate' ? (qf.graduationYear = y) : (qf.enrollmentYear = y))}
				onPickPerson={(p) => qf.pickExistingPerson(p, variant)}
				onClearPerson={() => qf.startNewPerson()}
			/>
		{/if}

		{#if qf.mode === 'full' || qf.step === 2}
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
			/>
		{/if}

		{#if qf.mode === 'full' || qf.step === 3}
			<QuestionnaireStepPhotos
				{variant}
				existingHasPhoto={qf.existingHasPhoto}
				bind:existingAvatarActions={qf.existingAvatarActions}
				bind:photoUrl={qf.photoUrl}
				bind:avatarViaMessenger={qf.avatarViaMessenger}
				bind:extraAvatars={qf.extraAvatars}
				bind:galleryPhotos={qf.galleryPhotos}
			/>
		{/if}

		{#if qf.mode === 'full' || qf.step === 4}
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
		{/if}

		{#if qf.mode === 'full' || qf.step === 5}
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
		{/if}

		{#if qf.mode === 'full' || qf.step === 6}
			<QuestionnaireStepAbout
				{variant}
				graduationYear={qf.graduationYear}
				bind:bio={qf.bio}
				bind:extra={qf.extra}
			/>
		{/if}

		<QuestionnaireBottomNav
			mode={qf.mode}
			step={qf.step}
			{activeYear}
			{showFooterNote}
			{fallbackFormUrl}
			submitting={qf.submitting}
			onStepChange={(s) => qf.goToStep(s, variant)}
			onStartNewPerson={() => qf.startNewPerson()}
			onSubmit={() => qf.submitStructured(variant, clearDraft)}
		/>
	{/if}
</div>
