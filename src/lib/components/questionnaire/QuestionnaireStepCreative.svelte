<script lang="ts">
	import { GraduationCap, Plus, Trash2, UserCheck, Users, X } from '@lucide/svelte';
	import type {
		SubmissionDepartment,
		SubmissionMasterEntry,
		SubmissionTeacherEntry,
		SubmissionVariant
	} from '#lib/schemas/submissions';
	import {
		getMasterAvatar,
		suggestGroups,
		suggestMasters,
		suggestTeachers
	} from '#lib/utils/questionnaireHelpers';
	import { attachAdaptiveChipLimit } from '#lib/utils/adaptiveChipLimit';

	interface Props {
		variant: SubmissionVariant;
		activeYear: number | null;
		departments: SubmissionDepartment[];
		groups: string[];
		masters: SubmissionMasterEntry[];
		teachers: SubmissionTeacherEntry[];
		onGroupsChange: (g: string[]) => void;
		onMastersChange: (m: SubmissionMasterEntry[]) => void;
		onTeachersChange: (t: SubmissionTeacherEntry[]) => void;
		onPendingChange?: (msg: string | null) => void;
	}

	let {
		variant,
		activeYear,
		departments,
		groups,
		masters,
		teachers,
		onGroupsChange,
		onMastersChange,
		onTeachersChange,
		onPendingChange
	}: Props = $props();

	let groupQuery = $state('');
	let masterQuery = $state('');
	let teacherQuery = $state('');

	const pendingWarning = $derived.by(() => {
		if (groupQuery.trim()) return 'У полі групи залишився недоданий текст — натисніть «Додати» (або Enter) чи очистіть поле.';
		if (masterQuery.trim()) return 'У полі майстра курсу залишився недоданий текст — натисніть «Додати» (або Enter) чи очистіть поле.';
		if (teacherQuery.trim()) return 'У полі викладача залишився недоданий текст — натисніть «Додати» (або Enter) чи очистіть поле.';
		return null;
	});

	$effect(() => {
		onPendingChange?.(pendingWarning);
		return () => onPendingChange?.(null);
	});

	const schoolLabel = $derived(
		variant === 'student'
			? 'ОТШ'
			: activeYear === null
				? 'ДТШ/МТШ/ОТШ'
				: activeYear <= 2010
					? 'ДТШ'
					: activeYear <= 2019
						? 'МТШ'
						: 'ОТШ'
	);

	const isMasterSelected = (name: string) =>
		masters.some((m) => m.name.toLowerCase() === name.toLowerCase());
	const isTeacherSelected = (name: string) =>
		teachers.some((t) => t.name.toLowerCase() === name.toLowerCase());

	const groupSuggestions = $derived(
		suggestGroups(groupQuery, activeYear, variant).filter((g) => !groups.includes(g.name))
	);
	const masterSuggestions = $derived(
		suggestMasters(masterQuery, { variant, departments, selectedGroups: groups }).filter(
			(m) => !isMasterSelected(m.fullName)
		)
	);
	const teacherSuggestions = $derived(
		suggestTeachers(teacherQuery, { variant, departments, selectedGroups: groups }).filter(
			(t) => !isTeacherSelected(t.fullName)
		)
	);

	const initials = (fullName: string) =>
		fullName
			.split(/\s+/)
			.slice(0, 2)
			.map((w) => w[0] ?? '')
			.join('')
			.toUpperCase();

	function addGroup(label: string) {
		const clean = label.trim();
		if (!clean || groups.includes(clean)) return;
		onGroupsChange([...groups, clean]);
		groupQuery = '';
	}

	function addMaster(entry: SubmissionMasterEntry) {
		const clean = entry.name.trim();
		if (!clean || isMasterSelected(clean)) return;
		onMastersChange([...masters, { ...entry, name: clean }]);
		masterQuery = '';
	}

	function defaultSubjectFor(subjects?: string[]): string | undefined {
		const clean = subjects?.filter((s) => s !== 'Участь у виставах' && s !== 'Режисер');
		const first = clean?.[0] ?? subjects?.[0];
		return first?.trim() || undefined;
	}

	function addTeacher(entry: SubmissionTeacherEntry & { subjects?: string[] }) {
		const clean = entry.name.trim();
		if (!clean || isTeacherSelected(clean)) return;
		const subject = entry.subject?.trim() || defaultSubjectFor(entry.subjects);
		onTeachersChange([
			...teachers,
			{ ...(entry.id ? { id: entry.id } : {}), name: clean, ...(subject ? { subject } : {}) }
		]);
		teacherQuery = '';
	}

	function updateTeacherSubject(index: number, subject: string) {
		onTeachersChange(
			teachers.map((t, idx) => {
				if (idx !== index) return t;
				const { subject: _removed, ...rest } = t;
				return subject.trim() ? { ...rest, subject } : rest;
			})
		);
	}
</script>

{#snippet miniAvatar(id: string | undefined, name: string)}
	{@const src = getMasterAvatar(id, name)}
	{#if src}
		<img {src} alt="" width="24" height="24" loading="lazy" class="gq__mini-avatar" />
	{:else}
		<span class="gq__mini-initials" aria-hidden="true">{initials(name)}</span>
	{/if}
{/snippet}

<section class="gq__card gq__two-col gq__two-col--even gq__two-col--fill" data-testid="gq-step-4-section">
	<div class="gq__col-stack">
		<div class="gq__subblock">
			<div class="gq__subblock-head">
				<label for="gq-group-input"><Users size={15} aria-hidden="true" /><span><span class="gq__phrase">Група</span> <span class="gq__phrase">(назва, не номер)</span></span></label>
				{#if groups.length > 0}<span class="gq__badge-count">{groups.length}</span>{/if}
			</div>
			{#if groups.length > 0}
				<div class="gq__selected-list">
					{#each groups as grp, i (grp)}
						<span class="gq__tag">
							<span>{grp}</span>
							<button type="button" aria-label="Прибрати групу {grp}" onclick={() => onGroupsChange(groups.filter((_, idx) => idx !== i))} data-testid="gq-group-remove-{i}-btn"><X size={13} aria-hidden="true" /></button>
						</span>
					{/each}
				</div>
			{/if}
			<div class="gq__add-row">
				<input id="gq-group-input" type="search" bind:value={groupQuery} placeholder="Пошук або власна назва групи" class="gq__input" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addGroup(groupQuery))} />
				<button type="button" class="gq__btn gq__btn--outline" disabled={!groupQuery.trim()} onclick={() => addGroup(groupQuery)} data-testid="gq-group-add-btn">
					<Plus size={16} aria-hidden="true" /><span>Додати</span>
				</button>
			</div>
			{#if groupQuery.trim()}<small class="gq__hint">Натисніть «Додати» або Enter, щоб додати групу до анкети</small>{/if}
			{#if groupSuggestions.length > 0}
				<div
					class="gq__chips gq__chips--compact"
					{@attach (node) => attachAdaptiveChipLimit(node, Boolean(groupQuery.trim()))}
				>
					{#each groupSuggestions as g (g.slug)}
						<button type="button" class="gq__chip" onclick={() => addGroup(g.name)} data-testid="gq-group-chip-{g.slug}-btn">
							<Plus size={13} aria-hidden="true" /><span>{g.name}</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<div class="gq__subblock">
			<div class="gq__subblock-head">
				<label for="gq-master-input"><GraduationCap size={15} aria-hidden="true" /><span>Майстер курсу ({schoolLabel})</span></label>
				{#if masters.length > 0}<span class="gq__badge-count">{masters.length}</span>{/if}
			</div>
			{#if masters.length > 0}
				<div class="gq__selected-list">
					{#each masters as mst, i (mst.name + i)}
						<span class="gq__tag">
							{@render miniAvatar(mst.id, mst.name)}
							<span>{mst.name}</span>
							<button type="button" aria-label="Прибрати майстра {mst.name}" onclick={() => onMastersChange(masters.filter((_, idx) => idx !== i))} data-testid="gq-master-remove-{i}-btn"><X size={13} aria-hidden="true" /></button>
						</span>
					{/each}
				</div>
			{/if}
			<div class="gq__add-row">
				<input id="gq-master-input" type="search" bind:value={masterQuery} placeholder="Пошук або ПІБ майстра" class="gq__input" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addMaster({ name: masterQuery }))} />
				<button type="button" class="gq__btn gq__btn--outline" disabled={!masterQuery.trim()} onclick={() => addMaster({ name: masterQuery })} data-testid="gq-master-add-btn">
					<Plus size={16} aria-hidden="true" /><span>Додати</span>
				</button>
			</div>
			{#if masterQuery.trim()}<small class="gq__hint">Натисніть «Додати» або Enter, щоб додати майстра до анкети</small>{/if}
			{#if (masters.length === 0 || masterQuery.trim().length > 0) && masterSuggestions.length > 0}
				<div
					class="gq__chips gq__chips--compact"
					class:gq__chips--avatar-rail={!masterQuery.trim()}
					{@attach (node) => attachAdaptiveChipLimit(node, Boolean(masterQuery.trim()))}
				>
					{#each masterSuggestions as m (m.id)}
						<button
							type="button"
							class="gq__chip gq__chip--avatar"
							aria-label={m.displayName || m.fullName}
							title={m.displayName || m.fullName}
							onclick={() => addMaster({ id: m.id, name: m.fullName })}
							data-testid="gq-master-chip-{m.id}-btn"
						>
							{@render miniAvatar(m.id, m.fullName)}
							<span class="gq__chip-name">{m.displayName || m.fullName}</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>
	</div>

	<div class="gq__subblock">
		<div class="gq__subblock-head">
			<label for="gq-teacher-input"><UserCheck size={15} aria-hidden="true" /><span>Викладачі та предмети</span></label>
			{#if teachers.length > 0}<span class="gq__badge-count">{teachers.length}</span>{/if}
		</div>
		{#if teachers.length > 0}
			<ul class="gq__items">
				{#each teachers as tc, i (tc.name + i)}
					<li class="gq__editable-item">
						<span class="gq__teacher-person">
							{@render miniAvatar(tc.id, tc.name)}
							<span class="gq__item-title">{tc.name}</span>
						</span>
						<button type="button" class="gq__del" aria-label="Видалити викладача" onclick={() => onTeachersChange(teachers.filter((_, idx) => idx !== i))} data-testid="gq-teacher-remove-{i}-btn"><Trash2 size={14} aria-hidden="true" /></button>
						<input type="text" value={tc.subject ?? ''} oninput={(e) => updateTeacherSubject(i, e.currentTarget.value)} placeholder="Предмет (напр. вокал, танець, сценічна мова)" aria-label="Предмет викладача {tc.name}" class="gq__input gq__inline-input" />
					</li>
				{/each}
			</ul>
		{/if}
		<div class="gq__add-row">
			<input id="gq-teacher-input" type="search" bind:value={teacherQuery} placeholder="Пошук або ПІБ викладача" class="gq__input" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addTeacher({ name: teacherQuery }))} />
			<button type="button" class="gq__btn gq__btn--outline" disabled={!teacherQuery.trim()} onclick={() => addTeacher({ name: teacherQuery })} data-testid="gq-teacher-add-btn">
				<Plus size={16} aria-hidden="true" /><span>Додати</span>
			</button>
		</div>
		{#if teacherQuery.trim()}<small class="gq__hint">Натисніть «Додати» або Enter, щоб додати викладача до анкети</small>{/if}
		{#if teacherSuggestions.length > 0}
			<div
				class="gq__chips gq__chips--compact"
				class:gq__chips--avatar-rail={!teacherQuery.trim()}
				{@attach (node) => attachAdaptiveChipLimit(node, Boolean(teacherQuery.trim()))}
			>
				{#each teacherSuggestions as t (t.id)}
					<button
						type="button"
						class="gq__chip gq__chip--avatar"
						aria-label={t.displayName || t.fullName}
						title={t.displayName || t.fullName}
						onclick={() => addTeacher({ id: t.id, name: t.fullName, subject: t.groupSubject, subjects: t.subjects })}
						data-testid="gq-teacher-chip-{t.id}-btn"
					>
						{@render miniAvatar(t.id, t.fullName)}
						<span class="gq__chip-name">{t.displayName || t.fullName}</span>
					</button>
				{/each}
			</div>
		{/if}
	</div>
</section>
