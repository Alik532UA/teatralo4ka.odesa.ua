<script lang="ts">
	import { ArrowRight } from '@lucide/svelte';
	import type { TeacherGuideController } from '#lib/controllers/teacherGuide.svelte';
	import { DUTIES, TABLES_FOLDER_LINK, type GuideRole } from '#lib/data/teacherGuide';
	import { dutiesDone } from '#lib/data/teacherGuideFlow';
	import GuideBack from './GuideBack.svelte';
	import GuideConfirmModal from './GuideConfirmModal.svelte';
	import GuideInstruction from './GuideInstruction.svelte';
	import GuideLinkCard from './GuideLinkCard.svelte';
	import GuideReturnHint from './GuideReturnHint.svelte';

	let { guide }: { guide: TeacherGuideController } = $props();

	const role = $derived(guide.state.role);
	const duties = $derived(role ? DUTIES[role] : []);
	const done = $derived(dutiesDone(role, guide.state.duties));
	const missing = $derived(duties.filter((d) => !guide.state.duties.includes(d.id)));

	/** Яке вікно відкрито: питання про роль або підтвердження галочок. */
	let asking = $state<'role' | 'duties' | null>(null);
	let dutiesBox: HTMLFieldSetElement | undefined = $state();

	/** «Я все заповнив(ла)» натискається завжди: якщо чогось бракує, пояснює, чого саме. */
	function finish() {
		if (done) guide.filled();
		else asking = role ? 'duties' : 'role';
	}

	/** Після закриття вікно саме повертає фокус на кнопку, тож свій ставимо трохи згодом. */
	function focusFirstDuty() {
		setTimeout(() => {
			const box = dutiesBox?.querySelector<HTMLInputElement>('input:not(:checked)');
			box?.scrollIntoView({ block: 'center' });
			box?.focus({ preventScroll: true });
		}, 0);
	}

	function pickRole(next: GuideRole) {
		asking = null;
		guide.chooseRole(next);
		focusFirstDuty();
	}
</script>

<section class="tg-step" data-testid="teacher-guide-fill-section">
	<h2 id="teacher-guide-step-title" tabindex="-1">Заповніть таблиці</h2>

	{#if guide.state.requested}
		<p class="tg-note" data-testid="teacher-guide-fill-requested-text">
			Заявку надіслано. Таблиці відкриються, коли Алік додасть доступ (зазвичай за добу).
		</p>
	{/if}

	<GuideLinkCard link={TABLES_FOLDER_LINK} scope="fill" />
	<GuideReturnHint />
	<GuideInstruction scope="fill" />

	<h3>Ви майстер курсу?</h3>
	<div class="tg-choices">
		<button
			type="button"
			class="tg-btn"
			aria-pressed={role === 'master'}
			data-testid="teacher-guide-fill-master-btn"
			onclick={() => guide.chooseRole('master')}
		>
			Так, майстер курсу
		</button>
		<button
			type="button"
			class="tg-btn"
			aria-pressed={role === 'teacher'}
			data-testid="teacher-guide-fill-teacher-btn"
			onclick={() => guide.chooseRole('teacher')}
		>
			Ні, лише мої предмети
		</button>
	</div>

	{#if role}
		<fieldset class="duties" bind:this={dutiesBox} data-testid="teacher-guide-fill-duties-fieldset">
			<legend>Коли заповните, поставте галочки</legend>
			{#each duties as duty (duty.id)}
				<label class="tg-check">
					<input
						type="checkbox"
						checked={guide.state.duties.includes(duty.id)}
						data-testid="teacher-guide-fill-{duty.id}-checkbox"
						onchange={() => guide.toggleDuty(duty.id)}
					/>
					<span>{duty.text}</span>
				</label>
			{/each}
		</fieldset>
	{/if}

	<div class="tg-actions">
		<GuideBack {guide} step="fill" />
		<button
			type="button"
			class="tg-btn tg-btn--primary"
			aria-disabled={done ? undefined : 'true'}
			data-testid="teacher-guide-fill-done-btn"
			onclick={finish}
		>
			<span>Я все заповнив(ла)</span><ArrowRight size={16} aria-hidden="true" />
		</button>
	</div>
</section>

{#if asking === 'role'}
	<GuideConfirmModal
		title="Ви майстер курсу?"
		lead="Від цього залежить, що саме треба підтвердити."
		actions={[
			{ id: 'master', label: 'Так, майстер курсу', kind: 'primary', run: () => pickRole('master') },
			{ id: 'teacher', label: 'Ні, лише мої предмети', kind: 'plain', run: () => pickRole('teacher') },
			{ id: 'close', label: 'Закрити', kind: 'ghost', run: () => (asking = null) }
		]}
		onClose={() => (asking = null)}
	/>
{:else if asking === 'duties'}
	<GuideConfirmModal
		title="Усе заповнено?"
		lead="Щоб піти далі, підтвердіть, що:"
		items={missing.map((d) => d.text)}
		actions={[
			{
				id: 'yes',
				label: 'Так, усе це заповнено',
				kind: 'primary',
				run: () => {
					asking = null;
					guide.confirmDuties();
				}
			},
			{
				id: 'back',
				label: 'Ні, повернутися',
				kind: 'plain',
				run: () => {
					asking = null;
					focusFirstDuty();
				}
			}
		]}
		onClose={() => (asking = null)}
	/>
{/if}

<style>
	.duties {
		margin: 0;
		padding: 0.25rem 1rem 0.5rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 0.5rem;
	}
	.duties legend {
		padding: 0 0.4rem;
		color: var(--text-muted);
		font-size: 0.9rem;
	}
</style>
