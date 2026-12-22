<script lang="ts">
	import { t } from 'svelte-i18n';
	import { browser } from '$app/env';
	import { onDestroy } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { SvelteMap } from 'svelte/reactivity';
	import { fly, type TransitionConfig } from 'svelte/transition';
	import './questionnaire/questionnaire.css';
	import QuestionnaireStepRenderer from './questionnaire/QuestionnaireStepRenderer.svelte';
	import QuestionnaireMessengerTab from './questionnaire/QuestionnaireMessengerTab.svelte';
	import QuestionnaireSuccess from './questionnaire/QuestionnaireSuccess.svelte';
	import QuestionnaireBottomNav from './questionnaire/QuestionnaireBottomNav.svelte';
	import QuestionnaireConsent from './questionnaire/QuestionnaireConsent.svelte';
	import QuestionnaireStepper, { type StepNum } from './questionnaire/QuestionnaireStepper.svelte';
	import QuestionnaireModeTabs, { type QuestionnaireMode } from './questionnaire/QuestionnaireModeTabs.svelte';
	import { QuestionnaireForm } from '#lib/controllers/questionnaire.svelte';
	import type { GraduateIndexEntry } from '#lib/data/graduates';
	import type { SubmissionVariant } from '#lib/schemas/submissions';
	import { storage } from '#lib/services/storage';
	import { formatSubmissionAsText } from '#lib/services/submissions';
	import {
		filterPeopleForStep,
		getAvailableYears,
		getPeopleByVariant
	} from '#lib/utils/questionnaireHelpers';
	import { isDraftForPerson } from '#lib/utils/questionnairePrefill';
	import { attachAdaptiveQuestionnaireFit, syncQuestionnaireFit } from '#lib/utils/adaptiveQuestionnaireFit';
	import { attachMarqueePlaceholders } from '#lib/utils/marqueePlaceholder';
	import {
		animateStepChildrenStagger,
		prefersReducedMotion,
		startAmbientSequence,
		syncSplashIntroPrompt,
		type AmbientStage
	} from '#lib/utils/questionnaireAnimations';

	interface Props {
		variant?: SubmissionVariant;
		fallbackFormUrl: string;
		initialPerson?: GraduateIndexEntry | null;
		onclose?: () => void;
		showFooterNote?: boolean;
		showTopbar?: boolean;
		mode?: QuestionnaireMode;
		ambientStage?: AmbientStage;
		enableAmbient?: boolean;
	}

	let {
		variant = 'graduate',
		fallbackFormUrl,
		initialPerson = null,
		onclose,
		showFooterNote = true,
		showTopbar = true,
		mode = $bindable<QuestionnaireMode>('step'),
		ambientStage = $bindable<AmbientStage>('off'),
		enableAmbient = true
	}: Props = $props();

	const qf = new QuestionnaireForm();
	const DRAFT_KEY = $derived(`questionnaire_draft_${variant}`);
	const minStep: StepNum = $derived(variant === 'student' ? 2 : 1);
	const effectiveStep: StepNum = $derived(variant === 'student' && qf.step === 1 ? 2 : qf.step);
	const yearsList = $derived(getAvailableYears(variant));
	const activeYear = $derived(variant === 'graduate' ? qf.graduationYear : qf.enrollmentYear);
	const peopleWeights = new SvelteMap<string, number>();
	const matchedPeople = $derived(
		filterPeopleForStep(variant, variant === 'student' ? null : activeYear, qf.personQuery, peopleWeights)
	);
	const nextReady = $derived(qf.isStepReady(effectiveStep, variant));
	const isStep1AmbientEligible = $derived(
		enableAmbient && variant === 'graduate' && qf.mode === 'step' && !qf.submitted && effectiveStep === 1 && activeYear === null
	);

	let gqRootEl = $state<HTMLElement | null>(null);
	let splashPlayed = false;
	let stopSequence: (() => void) | null = null;
	let prevRenderedStep: StepNum | null = null;
	let hasNavigatedSteps = false;

	onDestroy(() => {
		stopSequence?.();
		stopSequence = null;
	});

	$effect(() => {
		if (!browser) return;
		void activeYear;
		const list = getPeopleByVariant(variant);
		peopleWeights.clear();
		for (const person of list) peopleWeights.set(person.id, Math.random());
	});

	const STEP_LABELS: ReadonlyArray<readonly [StepNum, string]> = $derived(
		variant === 'student'
			? [
					[2, $t('questionnaire.stepsStudent.step2')],
					[3, $t('questionnaire.stepsStudent.step3')],
					[4, $t('questionnaire.stepsStudent.step4')],
					[5, $t('questionnaire.stepsStudent.step5')],
					[6, $t('questionnaire.stepsStudent.step6')]
				]
			: [
					[1, $t('questionnaire.stepsGraduate.step1')],
					[2, $t('questionnaire.stepsGraduate.step2')],
					[3, $t('questionnaire.stepsGraduate.step3')],
					[4, $t('questionnaire.stepsGraduate.step4')],
					[5, $t('questionnaire.stepsGraduate.step5')],
					[6, $t('questionnaire.stepsGraduate.step6')]
				]
	);

	let restoredDraft = $state(false);
	$effect(() => { qf.mode = mode; });
	$effect(() => { if (variant === 'student' && qf.step < 2) qf.step = 2; });
	$effect.pre(() => {
		if (!browser || restoredDraft) return;
		restoredDraft = true;
		const rawDraft = storage.get(DRAFT_KEY);
		if (initialPerson) {
			if (isDraftForPerson(rawDraft, initialPerson.id)) {
				qf.restoreDraft(rawDraft, variant);
				if (qf.mode === 'step' && qf.step < 2) qf.step = 2;
			} else {
				void qf.pickExistingPerson(initialPerson, variant, { immediateStep2: true });
			}
			return;
		}
		qf.restoreDraft(rawDraft, variant);
	});
	$effect.pre(() => {
		if (prevRenderedStep !== null && prevRenderedStep !== effectiveStep) hasNavigatedSteps = true;
		prevRenderedStep = effectiveStep;
	});
	$effect.pre(() => {
		if (!browser) return;
		if (!isStep1AmbientEligible) {
			stopSequence?.();
			stopSequence = null;
			ambientStage = 'off';
			return;
		}
		if (!splashPlayed) {
			splashPlayed = true;
			if (!prefersReducedMotion()) {
				stopSequence?.();
				stopSequence = startAmbientSequence(
					(next) => (ambientStage = next),
					() => isStep1AmbientEligible
				);
				return;
			}
		}
		if (ambientStage === 'off') ambientStage = 'ambient';
	});
	$effect(() => {
		syncSplashIntroPrompt(gqRootEl, ambientStage === 'splash');
	});
	$effect(() => {
		void effectiveStep;
		void qf.mode;
		syncQuestionnaireFit(gqRootEl);
		if (hasNavigatedSteps) showStepTop(gqRootEl);
	});
	$effect(() => { if (browser && restoredDraft && !qf.submitted) storage.set(DRAFT_KEY, JSON.stringify(qf.buildPayload(variant))); });
	$effect(() => {
		const invalidVocal = variant === 'student' || (qf.graduationYear !== null && qf.graduationYear > 2006);
		if (invalidVocal && qf.departments.includes('vocal')) {
			const next = qf.departments.filter((d) => d !== 'vocal');
			qf.departments = next.length ? next : ['theatre'];
		}
	});

	/* «Далі» натискають з низу довгого кроку — наступний мусить відкритися згори, а не на підвалі сайту. */
	function showStepTop(root: HTMLElement | null) {
		const modalBody = root?.closest('.form-modal__body');
		if (modalBody) modalBody.scrollTop = 0;
		else if (root && root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' });
	}

	export async function openMessengerMode() {
		await qf.openMessengerMode(variant);
		mode = qf.mode;
	}

	function selectMode(next: Exclude<QuestionnaireMode, 'text'>) {
		mode = next;
		qf.mode = next;
	}

	const clearDraft = () => browser && storage.remove(DRAFT_KEY);
	const FULL_STEPS: readonly StepNum[] = [1, 2, 3, 4, 5, 6];

	function stepSlideIn(node: HTMLElement, params: { dir: 1 | -1 }): TransitionConfig {
		if (!hasNavigatedSteps || prefersReducedMotion()) return { duration: 0 };
		return fly(node, { x: params.dir * 24, duration: 460, opacity: 0.08, easing: cubicOut });
	}
	function stepSlideOut(node: HTMLElement, params: { dir: 1 | -1 }): TransitionConfig {
		if (prefersReducedMotion()) return { duration: 0 };
		return fly(node, { x: -params.dir * 68, duration: 340, opacity: 0, easing: cubicOut });
	}
	function attachStepStagger(node: HTMLElement) {
		if (hasNavigatedSteps) animateStepChildrenStagger(node, qf.navDir);
	}
</script>

<div
	bind:this={gqRootEl}
	class="gq"
	class:gq--step={qf.mode === 'step' && !qf.submitted}
	class:gq--full={qf.mode === 'full' && !qf.submitted}
	data-gq-stage={ambientStage !== 'off' ? ambientStage : undefined}
	data-gq-step={qf.mode === 'step' && !qf.submitted ? effectiveStep : undefined}
	{@attach (node) => attachAdaptiveQuestionnaireFit(node, () => qf.mode !== 'full' || qf.submitted)}
	{@attach attachMarqueePlaceholders}
	data-testid="graduate-questionnaire-panel"
>
	{#if showTopbar}
		<div class="gq__topbar">
			<QuestionnaireModeTabs mode={qf.mode} onSelectMode={selectMode} onOpenMessenger={openMessengerMode} />
		</div>
	{/if}

	{#if qf.submitted}
		<QuestionnaireSuccess
			{variant}
			onCopyText={() => qf.copyTemplate(formatSubmissionAsText(qf.buildPayload(variant), variant))}
			onReset={() => { qf.submitted = false; qf.step = minStep; }}
			{onclose}
		/>
	{:else if qf.mode === 'text'}
		<QuestionnaireMessengerTab
			bind:rawText={qf.rawText}
			submitting={qf.submitting}
			onCopyAgain={() => qf.copyTemplate(qf.rawText)}
			onSubmitText={() => qf.submitText(variant, clearDraft)}
		/>
		{#if variant === 'student'}
			<QuestionnaireConsent bind:consentSelf={qf.consentSelf} bind:consentParents={qf.consentParents} onChange={() => qf.refreshMessengerText(variant)} />
		{/if}
	{:else}
		{#if qf.mode === 'step'}
			<QuestionnaireStepper labels={STEP_LABELS} step={effectiveStep} onSelect={(s) => qf.goToStep(s, variant)} />
			<div class="gq__step-stage">
				{#key effectiveStep}
					<div
						class="gq__step-pane"
						data-gq-pane-step={effectiveStep}
						in:stepSlideIn={{ dir: qf.navDir }}
						out:stepSlideOut={{ dir: qf.navDir }}
						onoutrostart={(e) => {
							const el = e.currentTarget as HTMLElement;
							el.setAttribute('inert', '');
							el.style.pointerEvents = 'none';
						}}
						{@attach attachStepStagger}
					>
						<QuestionnaireStepRenderer {qf} {variant} stepNum={effectiveStep} {yearsList} {activeYear} {matchedPeople} />
					</div>
				{/key}
			</div>
		{:else}
			{#each FULL_STEPS as stepItem (stepItem)}
				<QuestionnaireStepRenderer {qf} {variant} stepNum={stepItem} {yearsList} {activeYear} {matchedPeople} />
			{/each}
		{/if}

		{#if variant === 'student' && (qf.mode === 'full' || effectiveStep === 6)}
			<QuestionnaireConsent bind:consentSelf={qf.consentSelf} bind:consentParents={qf.consentParents} />
		{/if}

		<QuestionnaireBottomNav
			mode={qf.mode}
			step={effectiveStep}
			{minStep}
			{activeYear}
			{showFooterNote}
			{fallbackFormUrl}
			submitting={qf.submitting}
			{nextReady}
			onStepChange={(s) => qf.goToStep(s, variant)}
			onStartNewPerson={() => qf.startNewPerson()}
			onSubmit={() => qf.submitStructured(variant, clearDraft)}
		/>
	{/if}
</div>
