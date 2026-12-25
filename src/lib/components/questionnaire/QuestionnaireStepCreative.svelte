<script lang="ts">
	import { t } from 'svelte-i18n';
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
	import FacePicker from '#lib/components/questionnaire/FacePicker.svelte';
	import { evenRows } from '#lib/utils/evenRows';
	import { groupTeacherPreset } from '#lib/utils/questionnaireRecords';
	import TeacherSubjectChips from '#lib/components/questionnaire/TeacherSubjectChips.svelte';
	import { defaultTeacherSubject, isCourseMaster } from '#lib/utils/teacherSubjects';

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
		if (groupQuery.trim()) return $t('questionnaire.creativePendingGroup');
		if (masterQuery.trim()) return $t('questionnaire.creativePendingMaster');
		if (teacherQuery.trim()) return $t('questionnaire.creativePendingTeacher');
		return null;
	});

	$effect(() => {
		onPendingChange?.(pendingWarning);
		return () => onPendingChange?.(null);
	});

	const schoolLabel = $derived(
		variant === 'student'
			? $t('questionnaire.schoolOtsh')
			: activeYear === null
				? $t('questionnaire.schoolAll')
				: activeYear <= 2010
					? $t('questionnaire.schoolDtsh')
					: activeYear <= 2019
						? $t('questionnaire.schoolMtsh')
						: $t('questionnaire.schoolOtsh')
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
			// Майстра курсу серед облич немає; пошук за прізвищем його знайде й попередить.
			(t) => !isTeacherSelected(t.fullName) && (teacherQuery.trim() || !isCourseMaster({ id: t.id, name: t.fullName }, masters))
		)
	);
	const hasGroupTeachers = $derived(
		groupTeacherPreset(groups, masters).some((p) => teachers.some((t) => t.id === p.id))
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
		const preset = groupTeacherPreset([clean], masters).filter((p) => !isTeacherSelected(p.name));
		if (preset.length > 0) onTeachersChange([...teachers, ...preset]);
		groupQuery = '';
	}

	function addMaster(entry: SubmissionMasterEntry) {
		const clean = entry.name.trim();
		if (!clean || isMasterSelected(clean)) return;
		onMastersChange([...masters, { ...entry, name: clean }]);
		masterQuery = '';
	}

	function addTeacher(entry: SubmissionTeacherEntry) {
		const clean = entry.name.trim();
		if (!clean || isTeacherSelected(clean)) return;
		const subject = defaultTeacherSubject(entry.id, isCourseMaster(entry, masters), entry.subject);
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
				<label for="gq-group-input"><Users size={15} aria-hidden="true" /><span><span class="gq__phrase">{$t('questionnaire.groupLabel1')}</span> <span class="gq__phrase">{$t('questionnaire.groupLabel2')}</span></span></label>
				{#if groups.length > 0}<span class="gq__badge-count">{groups.length}</span>{/if}
			</div>
			{#if groups.length > 0}
				<div class="gq__selected-list">
					{#each groups as grp, i (grp)}
						<span class="gq__tag">
							<span>{grp}</span>
							<button type="button" aria-label={$t('questionnaire.groupRemoveAria', { values: { name: grp } })} onclick={() => onGroupsChange(groups.filter((_, idx) => idx !== i))} data-testid="gq-group-remove-{i}-btn"><X size={13} aria-hidden="true" /></button>
						</span>
					{/each}
				</div>
			{/if}
			<div class="gq__add-row">
				<input id="gq-group-input" type="search" bind:value={groupQuery} placeholder={$t('questionnaire.groupPlaceholder')} class="gq__input" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addGroup(groupQuery))} />
				<button type="button" class="gq__btn gq__btn--outline" disabled={!groupQuery.trim()} onclick={() => addGroup(groupQuery)} data-testid="gq-group-add-btn">
					<Plus size={16} aria-hidden="true" /><span>{$t('questionnaire.addBtn')}</span>
				</button>
			</div>
			{#if groupQuery.trim()}<small class="gq__hint">{$t('questionnaire.groupHint')}</small>{/if}
			{#if groupSuggestions.length > 0}
				<div
					class="gq__chips gq__chips--compact"
					{@attach (node) => attachAdaptiveChipLimit(node, Boolean(groupQuery.trim()))}
					{@attach evenRows}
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
				<label for="gq-master-input"><GraduationCap size={15} aria-hidden="true" /><span>{$t('questionnaire.masterLabel', { values: { school: schoolLabel } })}</span></label>
				{#if masters.length > 0}<span class="gq__badge-count">{masters.length}</span>{/if}
			</div>
			{#if masters.length > 0}
				<div class="gq__selected-list">
					{#each masters as mst, i (mst.name + i)}
						<span class="gq__tag">
							{@render miniAvatar(mst.id, mst.name)}
							<span>{mst.name}</span>
							<button type="button" aria-label={$t('questionnaire.masterRemoveAria', { values: { name: mst.name } })} onclick={() => onMastersChange(masters.filter((_, idx) => idx !== i))} data-testid="gq-master-remove-{i}-btn"><X size={13} aria-hidden="true" /></button>
						</span>
					{/each}
				</div>
			{/if}
			<div class="gq__add-row">
				<input id="gq-master-input" type="search" bind:value={masterQuery} placeholder={$t('questionnaire.masterPlaceholder')} class="gq__input" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addMaster({ name: masterQuery }))} />
				<button type="button" class="gq__btn gq__btn--outline" disabled={!masterQuery.trim()} onclick={() => addMaster({ name: masterQuery })} data-testid="gq-master-add-btn">
					<Plus size={16} aria-hidden="true" /><span>{$t('questionnaire.addBtn')}</span>
				</button>
			</div>
			{#if masterQuery.trim()}<small class="gq__hint">{$t('questionnaire.masterHint')}</small>{/if}
			{#if masters.length === 0 && !masterQuery.trim() && masterSuggestions.length > 0}
				<FacePicker kind="master" people={masterSuggestions} onPick={(p) => addMaster({ id: p.id, name: p.fullName })} />
			{:else if masterQuery.trim() && masterSuggestions.length > 0}
				<div class="gq__chips gq__chips--compact" {@attach (node) => attachAdaptiveChipLimit(node, true)}>
					{#each masterSuggestions as m (m.id)}
						<button
							type="button"
							class="gq__chip gq__chip--avatar"
							aria-label={m.displayName || m.fullName}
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
			<label for="gq-teacher-input"><UserCheck size={15} aria-hidden="true" /><span>{$t('questionnaire.teacherLabel')}</span></label>
			{#if teachers.length > 0}<span class="gq__badge-count">{teachers.length}</span>{/if}
		</div>
		{#if hasGroupTeachers}
			<small class="gq__hint" data-testid="gq-teacher-preset-status">{$t('questionnaire.teacherFromGroup')}</small>
		{/if}
		{#if teachers.length > 0}
			<ul class="gq__items gq__items--grow">
				{#each teachers as tc, i (tc.name + i)}
					<li class="gq__editable-item">
						<span class="gq__teacher-person">
							{@render miniAvatar(tc.id, tc.name)}
							<span class="gq__item-title">{tc.name}</span>
						</span>
						<button type="button" class="gq__del" aria-label={$t('questionnaire.teacherRemoveAria')} onclick={() => onTeachersChange(teachers.filter((_, idx) => idx !== i))} data-testid="gq-teacher-remove-{i}-btn"><Trash2 size={14} aria-hidden="true" /></button>
						<input type="text" value={tc.subject ?? ''} oninput={(e) => updateTeacherSubject(i, e.currentTarget.value)} placeholder={$t('questionnaire.teacherSubjectPlaceholder')} aria-label={$t('questionnaire.teacherSubjectAria', { values: { name: tc.name } })} class="gq__input gq__inline-input" />
						<TeacherSubjectChips teacher={tc} isMaster={isCourseMaster(tc, masters)} index={i} onChange={(subject) => updateTeacherSubject(i, subject)} />
					</li>
				{/each}
			</ul>
		{/if}
		<div class="gq__add-row">
			<input id="gq-teacher-input" type="search" bind:value={teacherQuery} placeholder={$t('questionnaire.teacherPlaceholder')} class="gq__input" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addTeacher({ name: teacherQuery }))} />
			<button type="button" class="gq__btn gq__btn--outline" disabled={!teacherQuery.trim()} onclick={() => addTeacher({ name: teacherQuery })} data-testid="gq-teacher-add-btn">
				<Plus size={16} aria-hidden="true" /><span>{$t('questionnaire.addBtn')}</span>
			</button>
		</div>
		{#if teacherQuery.trim()}<small class="gq__hint">{$t('questionnaire.teacherHint')}</small>{/if}
		{#if teacherSuggestions.length > 0 && !teacherQuery.trim()}
			<FacePicker
				kind="teacher"
				people={teacherSuggestions}
				onPick={(p) => addTeacher({ id: p.id, name: p.fullName, subject: teacherSuggestions.find((s) => s.id === p.id)?.groupSubject })}
			/>
		{:else if teacherSuggestions.length > 0}
			<div class="gq__chips gq__chips--compact" {@attach (node) => attachAdaptiveChipLimit(node, true)}>
				{#each teacherSuggestions as t (t.id)}
					<button
						type="button"
						class="gq__chip gq__chip--avatar"
						aria-label={t.displayName || t.fullName}
						onclick={() => addTeacher({ id: t.id, name: t.fullName, subject: t.groupSubject })}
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
