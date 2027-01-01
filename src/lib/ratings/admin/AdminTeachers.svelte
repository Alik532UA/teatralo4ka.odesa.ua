<script lang="ts">
	import { ratingsApi } from '../firebase/api.ts';
	import { onMount, tick } from 'svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import AdminStaffPicker from './AdminStaffPicker.svelte';
	import AdminTeacherTable from './AdminTeacherTable.svelte';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';

	interface Props {
		admin: AdminRatingsStore;
	}
	let { admin }: Props = $props();

	let busy = $state(false);
	let revealedPins = $state<Array<{ id: string; name: string; pin: string }> | null>(null);
	let confirmAllText = $state('');
	let showResetAll = $state(false);
	let showPicker = $state(false);
	let newId = $state('');
	let newName = $state('');
	let newSubjects = $state('');
	let notice = $state<string | null>(null);
	let errorMsg = $state<string | null>(null);

	let failedPins = $state<Array<{ id: string; reason: string }>>([]);
	/** Чинні PIN за id викладача (D-24). */
	let pins = $state<Record<string, string>>({});
	let revealPanel = $state<HTMLElement | null>(null);

	async function loadPins() {
		try {
			pins = (await ratingsApi.adminGetPins({})).pins;
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося завантажити PIN.';
		}
	}

	onMount(() => void loadPins());

	/** Кнопка в рядку: заміна чинного PIN виводить викладача з системи, тож спершу питаємо. */
	async function issueOne(teacherId: string) {
		const teacher = admin.teachers.find((t) => t.id === teacherId);
		if (teacher?.hasPin) {
			const agreed = await toast.confirm(`Видати новий PIN: ${teacher.displayName}? Старий перестане діяти, викладач вийде з системи.`);
			if (!agreed) return;
		}
		await issueFor([teacherId]);
	}

	function csvCell(raw: string): string {
		const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
		return `"${neutralized.replace(/"/g, '""')}"`;
	}

	async function issueFor(ids: string[] | 'all') {
		busy = true;
		notice = null;
		errorMsg = null;
		failedPins = [];
		try {
			const res = await ratingsApi.adminIssuePins({ teacherIds: ids });
			pins = { ...pins, ...Object.fromEntries(res.issued.map((p) => [p.id, p.pin])) };
			// Один PIN видно прямо в його рядку; картки для друку — лише коли їх кілька.
			const [first] = res.issued;
			revealedPins = res.issued.length > 1 ? res.issued : null;
			if (res.issued.length === 1 && first) notice = `PIN для ${first.name}: ${first.pin}`;
			failedPins = res.failed ?? [];
			if (failedPins.length > 0) {
				errorMsg = `Частковий збій: не видано PIN для ${failedPins.length} викладачів (${failedPins.map((f) => f.id).join(', ')}).`;
			}
			showResetAll = false;
			confirmAllText = '';
			await admin.refreshTeachers();
			await tick();
			revealPanel?.scrollIntoView({ block: 'start' });
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося видати PIN.';
		} finally {
			busy = false;
		}
	}

	async function setActive(teacherId: string, active: boolean) {
		busy = true;
		notice = null;
		errorMsg = null;
		try {
			await ratingsApi.adminSetTeacher({ teacherId, patch: { active } });
			notice = active ? 'Викладача активовано' : 'Викладача відключено, сесії відкликано';
			await admin.refreshTeachers();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося змінити статус викладача.';
		} finally {
			busy = false;
		}
	}

	async function unlock(teacherId: string) {
		busy = true;
		notice = null;
		errorMsg = null;
		try {
			await ratingsApi.adminUnlockTeacher({ teacherId });
			notice = 'Блокування знято';
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося зняти блокування.';
		} finally {
			busy = false;
		}
	}

	async function revoke(teacherId: string) {
		busy = true;
		notice = null;
		errorMsg = null;
		try {
			await ratingsApi.adminRevokeSessions({ teacherId });
			notice = 'Сесії відкликано';
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося відкликати сесії.';
		} finally {
			busy = false;
		}
	}

	async function addTeacher(e: Event) {
		e.preventDefault();
		const id = newId.trim();
		const name = newName.trim();
		if (!id || !name) return;
		if (/[\\/]/.test(id) || id === '.' || id === '..' || /^__.*__$/.test(id)) {
			errorMsg = 'ID викладача містить недопустимі символи.';
			return;
		}
		busy = true;
		notice = null;
		errorMsg = null;
		try {
			await ratingsApi.adminSetTeacher({
				teacherId: id,
				create: true,
				patch: {
					displayName: name,
					shortName: name,
					subjects: newSubjects.split(',').map((s) => s.trim()).filter(Boolean),
					active: true
				}
			});
			newId = '';
			newName = '';
			newSubjects = '';
			notice = 'Викладача додано';
			await admin.refreshTeachers();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : 'Не вдалося додати викладача.';
		} finally {
			busy = false;
		}
	}

	function downloadPinsCsv() {
		if (!revealedPins) return;
		const rows = ['id,name,pin', ...revealedPins.map((p) => `${csvCell(p.id)},${csvCell(p.name)},${csvCell(p.pin)}`)];
		const blob = new Blob([`\uFEFF${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'ratings-pins.csv';
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 5000);
	}
</script>

<section class="rt-stack" data-testid="ratings-admin-teachers-section">
	<div class="rt-between">
		<h2 class="rt-title">Викладачі й PIN</h2>
		<button type="button" class="rt-btn rt-btn--danger" data-testid="ratings-admin-reset-all-btn" onclick={() => (showResetAll = !showResetAll)}>
			Скинути PIN усім
		</button>
	</div>

	{#if notice}<p class="rt-banner" data-testid="ratings-admin-teachers-message">{notice}</p>{/if}
	{#if errorMsg}<p class="rt-banner rt-banner--err" role="alert" data-testid="ratings-admin-teachers-error">{errorMsg}</p>{/if}
	{#if failedPins.length > 0}
		<div class="rt-row">
			<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-admin-retry-failed-pins-btn" onclick={() => issueFor(failedPins.map((f) => f.id))}>
				Повторити для невдалих ({failedPins.length})
			</button>
		</div>
	{/if}

	{#if showResetAll}
		<div class="rt-card rt-banner--err rt-stack" data-testid="ratings-admin-reset-all-panel">
			<strong>Усі старі PIN перестануть діяти, усі викладачі вийдуть із системи.</strong>
			<p class="rt-muted" style="margin:0;">Для підтвердження введіть слово <code>ПІДТВЕРДЖУЮ</code>:</p>
			<div class="rt-row">
				<input type="text" class="rt-input" style="max-width:220px;" bind:value={confirmAllText} data-testid="ratings-admin-reset-confirm-input" />
				<button type="button" class="rt-btn rt-btn--danger" disabled={busy || confirmAllText !== 'ПІДТВЕРДЖУЮ'} data-testid="ratings-admin-reset-confirm-btn" onclick={() => issueFor('all')}>
					Підтвердити скидання
				</button>
			</div>
		</div>
	{/if}

	{#if revealedPins}
		<div class="rt-card rt-banner--warn rt-stack" style="scroll-margin-top:9rem;" bind:this={revealPanel} data-testid="ratings-admin-pin-reveal-panel">
			<div class="rt-between">
				<strong>Нові PIN. Вони також видні в таблиці нижче.</strong>
				<div class="rt-row rt-no-print">
					<button type="button" class="rt-btn" data-testid="ratings-admin-pins-csv-btn" onclick={downloadPinsCsv}>CSV</button>
					<button type="button" class="rt-btn" data-testid="ratings-admin-pins-print-btn" onclick={() => window.print()}>Друк карток</button>
					<button type="button" class="rt-btn rt-btn--primary" data-testid="ratings-admin-pins-dismiss-btn" onclick={() => (revealedPins = null)}>Закрити</button>
				</div>
			</div>
			<div class="rt-pin-grid">
				{#each revealedPins as p (p.id)}
					<div class="rt-pin-card">
						<div class="rt-muted">ОТШ · Рейтинги</div>
						<div style="font-weight:700;margin:0.25rem 0;">{p.name}</div>
						<div style="font-family:monospace;font-size:1.6rem;letter-spacing:0.2em;" data-testid="ratings-admin-pin-value-{p.id}">{p.pin}</div>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	<form class="rt-card rt-row" onsubmit={addTeacher} data-testid="ratings-admin-add-teacher-form">
		<input type="text" class="rt-input" style="max-width:160px;" placeholder="slug (id)" bind:value={newId} data-testid="ratings-admin-new-tid-input" />
		<input type="text" class="rt-input" style="max-width:220px;" placeholder="Прізвище Ім'я" bind:value={newName} data-testid="ratings-admin-new-tname-input" />
		<input type="text" class="rt-input" style="max-width:220px;" placeholder="Предмети (через кому)" bind:value={newSubjects} data-testid="ratings-admin-new-tsubj-input" />
		<button type="submit" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-admin-add-teacher-btn">Додати</button>
		<button
			type="button"
			class="rt-btn"
			class:rt-btn--active={showPicker}
			aria-expanded={showPicker}
			data-testid="ratings-admin-pick-staff-btn"
			onclick={() => (showPicker = !showPicker)}
		>
			Вибрати з існуючих
		</button>
	</form>

	{#if showPicker}
		<AdminStaffPicker
			{admin}
			ondone={(message) => {
				showPicker = false;
				errorMsg = null;
				notice = message;
			}}
		/>
	{/if}

	<AdminTeacherTable
		{admin}
		{pins}
		{busy}
		onissue={issueOne}
		onunlock={unlock}
		onrevoke={revoke}
		onactive={setActive}
	/>
</section>
