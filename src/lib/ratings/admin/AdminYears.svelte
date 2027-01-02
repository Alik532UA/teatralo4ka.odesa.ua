<script lang="ts">
	import { toast } from '#lib/controllers/toast.svelte';
	import { ratingsApi } from '../firebase/api.ts';
	import AdminNewYear from './AdminNewYear.svelte';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';
	import type { AdminView } from './adminView.ts';
	import type { YearSemesters } from './years.ts';

	interface Props {
		admin: AdminRatingsStore;
		view: AdminView;
		onview: (patch: Partial<AdminView>) => void;
	}
	let { admin, view, onview }: Props = $props();

	let busy = $state(false);
	const semesters = $derived(admin.yearDoc?.semesters as YearSemesters | undefined);

	async function makeCurrent() {
		const year = admin.yearId;
		if (!(await toast.confirm(`Зробити ${year} поточним? Викладачі побачать групи й оцінки саме цього року.`))) return;
		busy = true;
		try {
			await ratingsApi.adminUpdateSettings({ target: 'ui', patch: { currentYearId: year } });
			await admin.loadAll({ silent: true });
			toast.success(`Поточний рік: ${year}`);
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Не вдалося змінити поточний рік.');
		} finally {
			busy = false;
		}
	}
</script>

<section class="rt-stack" data-testid="ratings-admin-years-section">
	<div class="rt-card rt-between">
		<div>
			<strong>Навчальний рік {admin.yearId}</strong>
			{#if semesters}
				<div class="rt-muted">
					I семестр {semesters['1']?.start} — {semesters['1']?.end} · II семестр {semesters['2']?.start} — {semesters['2']?.end}
				</div>
			{/if}
			<div class="rt-muted">Викладачі зараз бачать: {admin.currentYearId}</div>
		</div>
		<div class="rt-row">
			{#if admin.yearId !== admin.currentYearId && admin.years.includes(admin.yearId)}
				<button type="button" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-admin-make-current-btn" onclick={makeCurrent}>
					Зробити {admin.yearId} поточним
				</button>
			{/if}
			<button type="button" class="rt-btn" aria-expanded={view.view === 'newyear'} data-testid="ratings-admin-new-year-btn" onclick={() => onview({ view: view.view === 'newyear' ? null : 'newyear' })}>
				Новий навчальний рік
			</button>
		</div>
	</div>

	{#if view.view === 'newyear'}
		<AdminNewYear {admin} oncreated={(year) => onview({ year, view: null })} />
	{/if}
</section>
