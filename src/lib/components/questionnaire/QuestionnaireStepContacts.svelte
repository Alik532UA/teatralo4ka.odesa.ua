<script lang="ts">
	import { staticAsset } from '#lib/utils/asset';
	import {
		AtSign, Calendar, Globe, GraduationCap, Loader2, Mic,
		Music, Palette, Phone, Search, Theater, User, Video
	} from '@lucide/svelte';
		import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from '#lib/utils/questionnaireAnimations';
	import QuestionnaireExtraSocials from './QuestionnaireExtraSocials.svelte';
	import type { GraduateIndexEntry } from '#lib/data/graduates';
	import { getEnrollmentYearError, getNicknameError, suggestNickname } from '#lib/utils/questionnaireHelpers';
	import type { SubmissionDepartment, SubmissionSocialEntry, SubmissionVariant } from '#lib/schemas/submissions';

	interface Props {
		variant: SubmissionVariant;
		name: string;
		nickname: string;
		departments: SubmissionDepartment[];
		graduationYear: number | null;
		enrollmentYear: number | null;
		contact: string;
		instagram: string;
		facebook: string;
		youtube: string;
		extraSocials: SubmissionSocialEntry[];
		onToggleDept: (d: SubmissionDepartment) => void;
		matchedPeople?: GraduateIndexEntry[];
		existingGraduateId?: string;
		loadingProfile?: boolean;
		personQuery?: string;
		onPickPerson?: (p: GraduateIndexEntry) => void;
		onClearPerson?: () => void;
	}

	let {
		variant,
		name = $bindable(),
		nickname = $bindable(),
		departments,
		graduationYear = $bindable(),
		enrollmentYear = $bindable(),
		contact = $bindable(),
		instagram = $bindable(),
		facebook = $bindable(),
		youtube = $bindable(),
		extraSocials = $bindable(),
		onToggleDept,
		matchedPeople = [],
		existingGraduateId = undefined,
		loadingProfile = false,
		personQuery = $bindable(''),
		onPickPerson,
		onClearPerson
	}: Props = $props();

	let studentLookupOpen = $state(false);
	let gradYearFocused = $state(false);
	let enrollFocused = $state(false);
	let cardEl = $state<HTMLElement | null>(null);
	let settledGradYear = $state<number | null>(graduationYear);
	$effect.pre(() => {
		if (!gradYearFocused || graduationYear === null || graduationYear >= 1000) {
			settledGradYear = graduationYear;
		}
	});
	const showVocalDept = $derived(
		variant === 'graduate' && (settledGradYear === null || settledGradYear <= 2006)
	);
	let prevShowVocal: boolean | null = null;
	$effect.pre(() => {
		const nextShow = showVocalDept;
		if (prevShowVocal !== null && prevShowVocal !== nextShow && cardEl && !prefersReducedMotion()) {
			const children = [...cardEl.children] as HTMLElement[];
			const beforeTops = new Map(children.map((el) => [el, el.getBoundingClientRect().top]));
			void tick().then(() => {
				if (!cardEl) return;
				for (const el of children) {
					const oldTop = beforeTops.get(el);
					if (oldTop === undefined) continue;
					const dy = oldTop - el.getBoundingClientRect().top;
					if (Math.abs(dy) >= 0.5) {
						el.animate?.(
							[{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
							{ duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
						);
					}
				}
			});
		}
		prevShowVocal = nextShow;
	});
	const errDuration = $derived(prefersReducedMotion() ? 0 : 220);
	const initials = (fullName: string) =>
		fullName.split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();

	const DEPARTMENT_OPTIONS: Array<{
		id: SubmissionDepartment;
		label: string;
		graduateOnly?: boolean;
	}> = [
		{ id: 'theatre', label: 'Театральне' },
		{ id: 'art', label: 'Художнє' },
		{ id: 'music', label: 'Музичне' },
		{ id: 'vocal', label: 'Вокальне (до 2006 року)', graduateOnly: true }
	];

	const currentYear = new Date().getFullYear();
	const enrollPlaceholder = $derived(
		variant === 'graduate' && settledGradYear
			? `наприклад: ${Math.max(1981, settledGradYear - 6)}`
			: `наприклад: ${variant === 'student' ? currentYear - 2 : currentYear - 6}`
	);
	const enrollMin = $derived(
		variant === 'graduate' && settledGradYear
			? settledGradYear - 15
			: variant === 'student' ? currentYear - 15 : 1981
	);
	const nickPlaceholder = $derived(`наприклад: ${suggestNickname(name)}`);
	const enrollError = $derived(
		enrollFocused && enrollmentYear !== null && enrollmentYear < 1000
			? null
			: getEnrollmentYearError(variant, enrollmentYear, graduationYear)
	);
	const nicknameError = $derived(getNicknameError(nickname));
	const nameMissing = $derived(name.trim().length < 2);
	const gradYearMissing = $derived(
		variant === 'graduate' &&
			!(gradYearFocused && graduationYear !== null && graduationYear < 1000) &&
			(!graduationYear || graduationYear < 1996 || graduationYear > currentYear + 1)
	);

	function handleNicknameInput(e: Event & { currentTarget: HTMLInputElement }) {
		const el = e.currentTarget;
		const lower = el.value.toLowerCase();
		if (el.value !== lower) {
			const start = el.selectionStart;
			const end = el.selectionEnd;
			el.value = lower;
			if (start !== null && end !== null) el.setSelectionRange(start, end);
		}
		nickname = lower;
	}
</script>

<section bind:this={cardEl} class="gq__card gq__card--contacts" data-testid="gq-step-2-section">
	{#if variant === 'student' && onPickPerson}
		<div class="gq__student-lookup" data-testid="gq-student-lookup-panel">
			{#if existingGraduateId}
				<div class="gq__student-lookup-bar">
					<span class="gq__muted">Підтягнуто дані картки: <strong>{name || existingGraduateId}</strong></span>
					{#if onClearPerson}
						<button type="button" class="gq__link-btn" onclick={() => { onClearPerson(); studentLookupOpen = false; }} data-testid="gq-clear-person-btn">
							Скинути вибір і заповнити як нового
						</button>
					{/if}
				</div>
			{:else if !studentLookupOpen}
				<button type="button" class="gq__link-btn gq__lookup-toggle" onclick={() => (studentLookupOpen = true)} data-testid="gq-student-lookup-btn">
					<Search size={14} aria-hidden="true" />
					<span><span class="gq__phrase">Вже є картка на «Планеті Творчості»?</span> <span class="gq__phrase">Знайти себе за іменем</span></span>
				</button>
			{:else}
				<div class="gq__field">
					<div class="gq__split-head">
						<label for="gq-student-search">
							<Search size={14} aria-hidden="true" />
							<span><span class="gq__phrase">Пошук існуючої картки учня</span> <span class="gq__phrase">(необовʼязково)</span></span>
						</label>
						<button type="button" class="gq__link-btn" onclick={() => { studentLookupOpen = false; personQuery = ''; }} data-testid="gq-student-lookup-hide-btn">
							Сховати
						</button>
					</div>
					<input id="gq-student-search" type="search" bind:value={personQuery} placeholder="Введіть прізвище або імʼя" class="gq__input" data-testid="gq-student-search-input" />
					{#if loadingProfile}
						<p class="gq__muted"><Loader2 size={14} class="spinner" aria-hidden="true" /> Підвантажуємо вашу анкету…</p>
					{/if}
					{#if personQuery.trim()}
						{#if matchedPeople.length > 0}
							<div class="gq__people-grid" data-testid="gq-people-list">
								{#each matchedPeople as person (person.id)}
									<button type="button" class="gq__person-dot" aria-label={person.name} data-tooltip={person.name} onclick={() => { onPickPerson(person); studentLookupOpen = false; }} data-testid="gq-person-{person.id}-btn">
										{#if person.hasPhoto}
											<img src={staticAsset(`graduates/${person.slug}-96.webp`)} alt="" width="52" height="52" loading="lazy" class="gq__person-avatar" />
										{:else}
											<span class="gq__person-initials" aria-hidden="true">{initials(person.name)}</span>
										{/if}
									</button>
								{/each}
							</div>
						{:else}
							<p class="gq__muted">Збігів не знайдено — просто заповніть анкету нижче.</p>
						{/if}
					{/if}
				</div>
			{/if}
		</div>
	{/if}

	<div class="gq__grid-2">
		<div class="gq__field">
			<label for="gq-name"><User size={15} aria-hidden="true" /><span>Імʼя Прізвище</span></label>
			<input id="gq-name" type="text" maxlength="160" bind:value={name} required placeholder="Якщо зміна прізвища — пиши два" class="gq__input" class:is-required-empty={nameMissing} data-testid="gq-name-input" />
		</div>
		<div class="gq__field">
			<label for="gq-nick"><AtSign size={15} aria-hidden="true" /><span><span class="gq__phrase">Nickname</span> <span class="gq__phrase gq__label-hint">(малі латинські літери для /nickname)</span></span></label>
			<input id="gq-nick" type="text" maxlength="80" value={nickname} oninput={handleNicknameInput} placeholder={nickPlaceholder} class="gq__input" aria-invalid={Boolean(nicknameError)} data-testid="gq-nick-input" />
			{#if nicknameError}<small class="gq__field-error" role="alert" transition:slide={{ duration: errDuration, easing: cubicOut }}>{nicknameError}</small>{/if}
		</div>
	</div>

	<div class="gq__field">
		<span class="gq__label">Відділення</span>
		<div class="gq__depts" class:is-required-empty={departments.length === 0}>
			{#each DEPARTMENT_OPTIONS.filter((d) => !d.graduateOnly || showVocalDept) as dept (dept.id)}
				<button type="button" class="gq__dept-btn" class:is-selected={departments.includes(dept.id)} onclick={() => onToggleDept(dept.id)} data-testid="gq-dept-{dept.id}-btn">
					{#if dept.id === 'theatre'}<Theater size={15} aria-hidden="true" />
					{:else if dept.id === 'art'}<Palette size={15} aria-hidden="true" />
					{:else if dept.id === 'music'}<Music size={15} aria-hidden="true" />
					{:else}<Mic size={15} aria-hidden="true" />
					{/if}
					<span>{dept.label}</span>
				</button>
			{/each}
		</div>
	</div>

	<div class="gq__grid-2">
		{#if variant === 'graduate'}
			<div class="gq__field">
				<label for="gq-grad-year"><GraduationCap size={15} aria-hidden="true" /><span>Рік випуску</span></label>
				<input id="gq-grad-year" type="number" min="1996" max={currentYear + 1} bind:value={graduationYear} onfocus={() => (gradYearFocused = true)} onblur={() => (gradYearFocused = false)} class="gq__input" class:is-required-empty={gradYearMissing} data-testid="gq-grad-year-input" />
			</div>
		{/if}
		<div class="gq__field">
			<label for="gq-enroll-year"><Calendar size={15} aria-hidden="true" /><span>Рік вступу</span></label>
			<input
				id="gq-enroll-year"
				type="number"
				min={enrollMin}
				max={variant === 'graduate' && graduationYear ? Math.min(currentYear, graduationYear - 1) : currentYear}
				bind:value={enrollmentYear}
				onfocus={() => (enrollFocused = true)}
				onblur={() => (enrollFocused = false)}
				placeholder={enrollPlaceholder}
				aria-invalid={Boolean(enrollError)}
				class="gq__input"
			/>
			{#if enrollError}<small class="gq__field-error" role="alert" transition:slide={{ duration: errDuration, easing: cubicOut }}>{enrollError}</small>{/if}
		</div>
	</div>

	<div class="gq__grid-2">
		<div class="gq__field">
			<label for="gq-ig"><Globe size={15} aria-hidden="true" /><span>Instagram</span></label>
			<input id="gq-ig" type="text" maxlength="500" bind:value={instagram} placeholder="https://www.instagram.com/..." class="gq__input" />
		</div>
		<div class="gq__field">
			<label for="gq-fb"><Globe size={15} aria-hidden="true" /><span>Facebook</span></label>
			<input id="gq-fb" type="text" maxlength="500" bind:value={facebook} placeholder="https://www.facebook.com/..." class="gq__input" />
		</div>
	</div>

	<div class="gq__grid-2">
		<div class="gq__field">
			<label for="gq-yt"><Video size={15} aria-hidden="true" /><span>YouTube</span></label>
			<input id="gq-yt" type="text" maxlength="500" bind:value={youtube} placeholder="https://www.youtube.com/..." class="gq__input" />
		</div>
		<div class="gq__field">
			<label for="gq-contact"><Phone size={15} aria-hidden="true" /><span>Телефон або Telegram</span></label>
			<input id="gq-contact" type="text" maxlength="120" bind:value={contact} placeholder="Щоб повідомити, коли сторінка буде готова" class="gq__input" />
		</div>
	</div>

	<QuestionnaireExtraSocials bind:extraSocials />
</section>
