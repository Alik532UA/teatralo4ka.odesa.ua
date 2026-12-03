<script lang="ts">
	import { t, locale } from "svelte-i18n";
	import { fade, fly } from "svelte/transition";
	import { focusTrap } from "#lib/utils/focusTrap";
	import { browser } from "$app/env";
	import { localizedPath } from '#lib/i18n/routing';
	import { syncSplashHeaderTitle, type AmbientStage } from '#lib/utils/questionnaireAnimations';
	import type { GraduateIndexEntry } from '#lib/data/graduates';
	import GraduateQuestionnaire from './GraduateQuestionnaire.svelte';
	import QuestionnaireModeTabs, { type QuestionnaireMode } from './questionnaire/QuestionnaireModeTabs.svelte';
	import FormHeaderActions from './questionnaire/FormHeaderActions.svelte';

	const FALLBACK_GOOGLE_FORMS = {
		graduate:
			"https://docs.google.com/forms/d/e/1FAIpQLSfT1mDSKiVjVSisavSUCBSfB43IE_Dj7dzP5EngQOA9O1V3Ng/viewform",
		student:
			"https://docs.google.com/forms/d/e/1FAIpQLSdJJl2M-N0p9lIId8BexVk7zCTXA4xg9inw1uhbTybDzY-LAA/viewform",
	} as const;

	interface Props {
		isOpen: boolean;
		onclose: () => void;
		variant?: keyof typeof FALLBACK_GOOGLE_FORMS;
		initialPerson?: GraduateIndexEntry | null;
	}

	let { isOpen, onclose, variant = 'graduate', initialPerson = null }: Props = $props();
	let mode = $state<QuestionnaireMode>('step');
	let ambientStage = $state<AmbientStage>('off');
	let modalEl = $state<HTMLElement | null>(null);
	let headerEl = $state<HTMLElement | null>(null);
	let titleWrapEl = $state<HTMLElement | null>(null);
	let questionnaireRef: ReturnType<typeof GraduateQuestionnaire> | undefined = $state();

	const TITLE_KEYS = {
		graduate: "galaxy.formModalTitle",
		student: "planet.formModalTitle",
	} as const;
	const lang = $derived<"uk" | "en">($locale === "en" ? "en" : "uk");
	const FALLBACK_URL = $derived(FALLBACK_GOOGLE_FORMS[variant]);
	const standalonePath = $derived(
		`${localizedPath(variant === "student" ? "/projects/creativity-planet/form/" : "/projects/galaxy-graduates/form/", lang)}${initialPerson ? `?person=${encodeURIComponent(initialPerson.id)}` : ""}`
	);
	const modalTitle = $derived(
		$t(TITLE_KEYS[variant], {
			default:
				variant === "student" ? $t("questionnaire.modalStudentTitle") : $t("questionnaire.modalGraduateTitle"),
		}),
	);

	$effect(() => {
		if (!isOpen) {
			mode = "step";
			ambientStage = "off";
			return;
		}
		if (!browser) return;
		const originalOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = originalOverflow;
		};
	});

	$effect.pre(() => {
		const centered = ambientStage === 'splash' || ambientStage === 'intro' || ambientStage === 'years';
		syncSplashHeaderTitle(headerEl, titleWrapEl, centered);
	});

	function handleKeydown(e: KeyboardEvent) {
		if (!isOpen) return;
		if (e.key === "Escape") {
			e.preventDefault();
			e.stopPropagation();
			onclose();
		}
	}

	function handlePopState() {
		if (isOpen) {
			const hasFormParam = new URL(window.location.href).searchParams.has(
				"form",
			);
			if (!hasFormParam) {
				onclose();
			}
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} onpopstate={handlePopState} />

{#if isOpen}
	<div
		class="form-backdrop"
		transition:fade={{ duration: 200 }}
		onclick={onclose}
		role="presentation"
		data-testid="graduate-form-backdrop"
	></div>

	<div
		bind:this={modalEl}
		class="form-modal"
		data-gq-stage={ambientStage !== 'off' ? ambientStage : undefined}
		role="dialog"
		aria-modal="true"
		aria-labelledby="graduate-form-title"
		transition:fly={{ y: 20, duration: 250 }}
		{@attach focusTrap({ initial: () => modalEl })}
		data-testid="graduate-form-modal"
	>
		<div
			bind:this={headerEl}
			class="form-modal__header"
			data-testid="graduate-form-header"
		>
			<div bind:this={titleWrapEl} class="form-modal__title-wrap">
				<h3
					class="form-modal__title"
					id="graduate-form-title"
					data-testid="graduate-form-title"
				>
					{modalTitle}
				</h3>
			</div>

			<div class="form-modal__modes">
				<QuestionnaireModeTabs
					{mode}
					onSelectMode={(m) => (mode = m)}
					onOpenMessenger={() =>
						questionnaireRef?.openMessengerMode()}
				/>
			</div>

			<FormHeaderActions
				{standalonePath}
				fallbackUrl={FALLBACK_URL}
				openInNewTabLabel={$t("galaxy.openInNewTab", {
					default: $t("questionnaire.openStandalone"),
				})}
				closeLabel={$t("common.close")}
				{onclose}
			/>
		</div>

		<div class="form-modal__body" data-testid="graduate-form-panel">
			<GraduateQuestionnaire
				bind:this={questionnaireRef}
				bind:mode
				bind:ambientStage
				{variant}
				{initialPerson}
				fallbackFormUrl={FALLBACK_URL}
				{onclose}
				showFooterNote={false}
				showTopbar={false}
			/>
		</div>
	</div>
{/if}

<style>
	.form-backdrop {
		position: fixed;
		inset: 0;
		z-index: 1000;
		background: rgb(3 6 20 / 0.35);
		backdrop-filter: blur(2px);
		-webkit-backdrop-filter: blur(2px);
	}

	.form-modal {
		--bg-page: #081428;
		--bg-card: #0f213d;
		--bg-surface: #0f213d;
		--border-main: rgb(130 175 245 / 0.22);
		--text-main: #eaf2ff;
		--text-title: #ffffff;
		--text-muted: #9eb7db;
		--accent-primary: #7eb8ff;
		--accent-text: #8cc4ff;
		--text-on-accent: #081428;
		position: fixed;
		z-index: 1001;
		left: 50%;
		top: 50%;
		translate: -50% -50%;
		width: min(1080px, 95vw);
		height: min(90vh, 880px);
		height: min(90dvh, 880px);
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		background: var(--bg-page);
		border: var(--hairline-width) solid rgb(130 175 245 / 0.3);
		border-radius: 1.5rem;
		box-shadow:
			0 24px 64px rgb(0 0 0 / 0.6),
			0 0 0 1px rgb(130 175 245 / 0.12);
		overflow: hidden;
		color: var(--text-main);
	}

	.form-modal__header {
		position: relative;
		z-index: 12;
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.6rem 1rem;
		padding: 0.85rem 1.25rem;
		border-bottom: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card);
	}

	.form-modal__title-wrap {
		position: relative;
		z-index: 4;
		min-width: 0;
		overflow: hidden;
		transform: translateX(var(--fm-title-dx, 0px));
		transition: transform 0.72s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.form-modal[data-gq-stage='splash'] .form-modal__title-wrap,
	.form-modal[data-gq-stage='intro'] .form-modal__title-wrap,
	.form-modal[data-gq-stage='years'] .form-modal__title-wrap {
		overflow: visible;
		transition: none;
	}

	.form-modal[data-gq-stage='header'] .form-modal__title-wrap,
	.form-modal[data-gq-stage='ambient'] .form-modal__title-wrap {
		overflow: visible;
	}

	.form-modal__title {
		width: fit-content;
		max-width: 100%;
		margin: 0;
		font-size: 1.1rem;
		font-weight: 600;
		color: var(--text-main);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.form-modal__modes {
		display: flex;
		justify-content: center;
		margin: 0 auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.form-modal__title-wrap {
			transform: none;
			transition: none;
		}
	}

	@container (max-width: 720px) {
		.form-modal__header {
			padding: 0.48rem 0.7rem;
			gap: 0.4rem 0.5rem;
		}

		.form-modal__title-wrap {
			flex: 1 1 0;
		}

		.form-modal__title {
			font-size: clamp(0.95rem, 4cqi, 1.08rem);
		}

		.form-modal__modes {
			order: 3;
			flex-basis: 100%;
			width: 100%;
			margin: 0;
		}
	}

	.form-modal__body {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overflow-x: hidden;
		padding: 1rem 1.25rem 0;
		background: var(--bg-page);
	}

	@container (max-width: 640px) {
		.form-modal__body {
			padding: 0.5rem 0 0;
		}
	}

	@media (max-width: 640px) {
		.form-modal {
			inset: 0;
			left: 0;
			top: 0;
			translate: none;
			width: 100%;
			height: 100vh;
			height: 100dvh;
			border: none;
			border-radius: 0;
			box-shadow: none;
		}

		:global(body:has(.form-modal) [data-testid="app-version-value"]) {
			z-index: 900;
		}
	}
</style>
