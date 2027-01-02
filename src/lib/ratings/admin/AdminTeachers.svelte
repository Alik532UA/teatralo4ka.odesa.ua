<script lang="ts">
	import { onMount } from 'svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { ratingsApi } from '../firebase/api.ts';
	import AdminAddTeacher from './AdminAddTeacher.svelte';
	import AdminPinCards from './AdminPinCards.svelte';
	import AdminTeacherTable from './AdminTeacherTable.svelte';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';
	import type { AdminView } from './adminView.ts';
	import { filterTeachers, TEACHER_FILTERS, teacherState, type TeacherFilter } from './teacherList.ts';

	interface Props {
		admin: AdminRatingsStore;
		view: AdminView;
		loginUrl: string;
		onview: (patch: Partial<AdminView>) => void;
	}
	let { admin, view, loginUrl, onview }: Props = $props();

	let busy = $state(false);
	/** Чинні PIN за id викладача (D-24). */
	let pins = $state<Record<string, string>>({});
	let cards = $state<Array<{ id: string; name: string; pin: string }> | null>(null);
	let confirmAllText = $state('');
	let showResetAll = $state(false);
	let failed = $state<string[]>([]);
	let search = $state('');

	const filter = $derived(TEACHER_FILTERS.find((f) => f.id === view.view)?.id ?? 'all');
	const visible = $derived(filterTeachers(admin.teachers, filter, search));
	const withoutPin = $derived(admin.teachers.filter((t) => teacherState(t) === 'nopin'));
	const printable = $derived(visible.filter((t) => t.active && pins[t.id]));

	const countOf = (id: TeacherFilter) => filterTeachers(admin.teachers, id, '').length;

	onMount(async () => {
		try {
			pins = (await ratingsApi.adminGetPins({})).pins;
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Не вдалося завантажити PIN.');
		}
	});

	/** Спільна обгортка дії: блокування кнопок і сповіщення там, де його видно. */
	async function run(action: () => Promise<string>, fallback: string) {
		busy = true;
		try {
			toast.success(await action());
		} catch (e) {
			toast.error(e instanceof Error ? e.message : fallback);
		} finally {
			busy = false;
		}
	}

	const nameOf = (id: string) => admin.teacherName(id);

	function issueFor(ids: string[] | 'all') {
		failed = [];
		return run(async () => {
			const res = await ratingsApi.adminIssuePins({ teacherIds: ids });
			pins = { ...pins, ...Object.fromEntries(res.issued.map((p) => [p.id, p.pin])) };
			// Один PIN видно прямо в його рядку; картки для друку — лише коли їх кілька.
			cards = res.issued.length > 1 ? res.issued : null;
			failed = (res.failed ?? []).map((f) => f.id);
			showResetAll = false;
			confirmAllText = '';
			await admin.refreshTeachers();
			const [first] = res.issued;
			return res.issued.length === 1 && first ? `PIN для ${first.name}: ${first.pin}` : `Видано PIN: ${res.issued.length}`;
		}, 'Не вдалося видати PIN.');
	}

	/** Заміна чинного PIN виводить викладача з системи, тож спершу питаємо. */
	async function issueOne(id: string) {
		const replacing = admin.teachers.find((t) => t.id === id)?.hasPin;
		if (replacing && !(await toast.confirm(`Видати новий PIN: ${nameOf(id)}? Старий перестане діяти, викладач вийде з системи.`))) return;
		await issueFor([id]);
	}

	async function issueMissing() {
		const ids = withoutPin.map((t) => t.id);
		if (!(await toast.confirm(`Видати PIN усім, хто його ще не має (${ids.length})? Чинні PIN не зміняться.`))) return;
		await issueFor(ids);
	}

	async function setActive(id: string, active: boolean) {
		if (!active && !(await toast.confirm(`Відключити ${nameOf(id)}? Доступ зникне одразу.`))) return;
		await run(async () => {
			await ratingsApi.adminSetTeacher({ teacherId: id, patch: { active } });
			await admin.refreshTeachers();
			return active ? 'Викладача активовано' : 'Викладача відключено, сесії відкликано';
		}, 'Не вдалося змінити статус викладача.');
	}

	const unlock = (id: string) =>
		run(async () => {
			await ratingsApi.adminUnlockTeacher({ teacherId: id });
			return 'Блокування знято';
		}, 'Не вдалося зняти блокування.');

	async function revoke(id: string) {
		if (!(await toast.confirm(`Вийти на всіх пристроях: ${nameOf(id)}? PIN не зміниться.`))) return;
		await run(async () => {
			await ratingsApi.adminRevokeSessions({ teacherId: id });
			return 'Сесії відкликано';
		}, 'Не вдалося відкликати сесії.');
	}
</script>

<section class="rt-stack" data-testid="ratings-admin-teachers-section">
	<div class="rt-between">
		<h2 class="rt-title">Викладачі й PIN</h2>
		<div class="rt-row">
			{#if withoutPin.length > 0}
				<button type="button" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-admin-issue-missing-btn" onclick={issueMissing}>
					Видати PIN тим, хто без нього ({withoutPin.length})
				</button>
			{/if}
			<button
				type="button"
				class="rt-btn"
				disabled={printable.length === 0}
				data-testid="ratings-admin-pin-cards-btn"
				onclick={() => (cards = printable.map((t) => ({ id: t.id, name: t.displayName, pin: pins[t.id] ?? '' })))}
			>
				Картки PIN ({printable.length})
			</button>
			<button type="button" class="rt-btn rt-btn--danger" data-testid="ratings-admin-reset-all-btn" onclick={() => (showResetAll = !showResetAll)}>
				Скинути PIN усім
			</button>
		</div>
	</div>

	{#if failed.length > 0}
		<div class="rt-banner rt-banner--err rt-row" role="alert" data-testid="ratings-admin-teachers-error">
			<span>PIN не видано: {failed.map(nameOf).join(', ')}.</span>
			<button type="button" class="rt-btn rt-btn--sm" disabled={busy} data-testid="ratings-admin-retry-failed-pins-btn" onclick={() => issueFor(failed)}>
				Повторити ({failed.length})
			</button>
		</div>
	{/if}

	{#if showResetAll}
		<div class="rt-card rt-banner--err rt-stack" data-testid="ratings-admin-reset-all-panel">
			<strong>Усі старі PIN перестануть діяти, усі викладачі вийдуть із системи.</strong>
			<p class="rt-muted" style="margin:0;">Для підтвердження введіть слово <code>ПІДТВЕРДЖУЮ</code>:</p>
			<div class="rt-row">
				<input type="text" class="rt-input" style="max-width:220px;" aria-label="Слово підтвердження" bind:value={confirmAllText} data-testid="ratings-admin-reset-confirm-input" />
				<button type="button" class="rt-btn rt-btn--danger" disabled={busy || confirmAllText !== 'ПІДТВЕРДЖУЮ'} data-testid="ratings-admin-reset-confirm-btn" onclick={() => issueFor('all')}>
					Підтвердити скидання
				</button>
			</div>
		</div>
	{/if}

	{#if cards}
		<AdminPinCards {cards} onclose={() => (cards = null)} />
	{/if}

	<AdminAddTeacher {admin} />

	<div class="rt-row rt-no-print">
		<input type="search" class="rt-input" style="max-width:280px;" placeholder="Пошук за прізвищем" aria-label="Пошук викладача за прізвищем" bind:value={search} data-testid="ratings-admin-teacher-search-input" />
		{#each TEACHER_FILTERS as f (f.id)}
			<button type="button" class="rt-btn rt-btn--sm" class:rt-btn--active={filter === f.id} aria-pressed={filter === f.id} data-testid="ratings-admin-teacher-filter-{f.id}-btn" onclick={() => onview({ view: f.id === 'all' ? null : f.id })}>
				{f.label} ({countOf(f.id)})
			</button>
		{/each}
	</div>

	<AdminTeacherTable
		{admin}
		teachers={visible}
		{pins}
		{busy}
		{loginUrl}
		onissue={issueOne}
		onunlock={unlock}
		onrevoke={revoke}
		onactive={setActive}
	/>
</section>
