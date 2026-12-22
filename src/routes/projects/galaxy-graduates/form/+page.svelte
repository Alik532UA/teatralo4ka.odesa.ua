<script lang="ts">
	import { browser } from '$app/env';
	import { t, locale } from 'svelte-i18n';
	import { ArrowLeft } from '@lucide/svelte';
	import { getGraduateById } from '#lib/data/graduateLookup';
	import { localizedPath } from '#lib/i18n/routing';
	import GraduateQuestionnaire from '#lib/components/GraduateQuestionnaire.svelte';
	import '#lib/components/questionnaire/formPage.css';

	const FALLBACK_GRADUATE_FORM =
		'https://docs.google.com/forms/d/e/1FAIpQLSfT1mDSKiVjVSisavSUCBSfB43IE_Dj7dzP5EngQOA9O1V3Ng/viewform';

	const lang = $derived<'uk' | 'en'>($locale === 'en' ? 'en' : 'uk');
	const galaxyHref = $derived(localizedPath('/projects/galaxy-graduates/', lang));
	const initialPerson = $derived.by(() => {
		if (!browser) return null;
		const id = new URLSearchParams(window.location.search).get('person');
		return id ? (getGraduateById(id) ?? null) : null;
	});
</script>

<svelte:head>
	<title>{$t('seo.pages.galaxyForm.title')} | {$t('hero.title')}</title>
</svelte:head>

<section class="form-page container" data-testid="graduate-form-page-section">
	<div class="form-page__header">
		<a class="form-page__back" href={galaxyHref} data-testid="graduate-form-page-galaxy-link">
			<ArrowLeft size={16} aria-hidden="true" />
			<span>{$t('galaxy.backToGalaxy', { default: 'До Галактики випускників' })}</span>
		</a>
		<h1>{$t('galaxy.formModalTitle', { default: 'Анкета випускника ДТШ/МТШ/ОТШ' })}</h1>
	</div>

	<GraduateQuestionnaire variant="graduate" {initialPerson} fallbackFormUrl={FALLBACK_GRADUATE_FORM} enableAmbient={false} />
</section>

<style>
	.form-page {
		max-width: 880px;
		margin: 0 auto;
		padding: 2rem 1rem 4rem;
	}
	.form-page__header {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-bottom: 1.5rem;
	}
	.form-page__header h1 {
		margin: 0;
		font-size: clamp(1.5rem, 3vw, 2rem);
	}
	.form-page__back {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		width: fit-content;
		padding: 0.45rem 0.95rem;
		border-radius: 9999px;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-card);
		color: var(--text-main);
		text-decoration: none;
		font-weight: 600;
		font-size: 0.9rem;
	}
</style>
