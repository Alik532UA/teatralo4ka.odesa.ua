<script lang="ts">
	import {
		AtSign,
		Calendar,
		Globe,
		GraduationCap,
		Mic,
		Music,
		Palette,
		Phone,
		Theater,
		User,
		Video
	} from 'lucide-svelte';
	import QuestionnaireExtraSocials from './QuestionnaireExtraSocials.svelte';
	import {
		getEnrollmentYearError,
		getNicknameError,
		suggestNickname
	} from '$lib/utils/questionnaireHelpers';
	import type {
		SubmissionDepartment,
		SubmissionSocialEntry,
		SubmissionVariant
	} from '$lib/schemas/submissions';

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
		onToggleDept
	}: Props = $props();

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
		variant === 'graduate' && graduationYear
			? `наприклад: ${Math.max(1981, graduationYear - 6)}`
			: `наприклад: ${variant === 'student' ? currentYear - 2 : currentYear - 6}`
	);
	const enrollMin = $derived(
		variant === 'graduate' && graduationYear
			? graduationYear - 15
			: variant === 'student'
				? currentYear - 15
				: 1981
	);
	const nickPlaceholder = $derived(`наприклад: ${suggestNickname(name)}`);
	const enrollError = $derived(
		getEnrollmentYearError(variant, enrollmentYear, graduationYear)
	);
	const nicknameError = $derived(getNicknameError(nickname));
	const nameMissing = $derived(name.trim().length < 2);
	const gradYearMissing = $derived(
		variant === 'graduate' &&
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

<section class="gq__card" data-testid="gq-step-2-section">
	<div class="gq__grid-2">
		<div class="gq__field">
			<label for="gq-name"><User size={15} aria-hidden="true" /><span>Імʼя Прізвище</span></label>
			<input id="gq-name" type="text" maxlength="160" bind:value={name} required placeholder="Якщо зміна прізвища — пиши два" class="gq__input" class:is-required-empty={nameMissing} data-testid="gq-name-input" />
		</div>
		<div class="gq__field">
			<label for="gq-nick"><AtSign size={15} aria-hidden="true" /><span>Nickname (малі латинські літери для /nickname)</span></label>
			<input id="gq-nick" type="text" maxlength="80" value={nickname} oninput={handleNicknameInput} placeholder={nickPlaceholder} class="gq__input" aria-invalid={Boolean(nicknameError)} data-testid="gq-nick-input" />
			{#if nicknameError}<small class="gq__field-error" role="alert">{nicknameError}</small>{/if}
		</div>
	</div>

	<div class="gq__field">
		<span class="gq__label">Відділення</span>
		<div class="gq__depts" class:is-required-empty={departments.length === 0}>
			{#each DEPARTMENT_OPTIONS.filter((d) => !(d.graduateOnly && (variant === 'student' || (graduationYear != null && graduationYear > 2006)))) as dept (dept.id)}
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
				<input id="gq-grad-year" type="number" min="1996" max={currentYear + 1} bind:value={graduationYear} class="gq__input" class:is-required-empty={gradYearMissing} data-testid="gq-grad-year-input" />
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
				placeholder={enrollPlaceholder}
				aria-invalid={Boolean(enrollError)}
				class="gq__input"
			/>
			{#if enrollError}<small class="gq__field-error" role="alert">{enrollError}</small>{/if}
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
