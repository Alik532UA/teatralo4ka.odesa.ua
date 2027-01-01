<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { ratingsApi } from '../firebase/api.ts';
	import { SUBJECT_CATALOG } from '../import/defaults.ts';
	import { IMPORT_FORMAT, IMPORT_VERSION } from '../import/format.ts';
	import { nameKey } from '../import/names.ts';
	import { staffCandidates, type StaffCandidate } from '../import/siteStaff.ts';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';

	interface Props {
		admin: AdminRatingsStore;
		ondone: (message: string) => void;
	}
	let { admin, ondone }: Props = $props();

	let candidates = $state<StaffCandidate[]>([]);
	const selected = new SvelteSet<string>();
	let busy = $state(false);
	let errorMsg = $state<string | null>(null);

	const existing = $derived({
		ids: new Set(admin.teachers.map((t) => t.id)),
		names: new Set(admin.teachers.map((t) => nameKey(t.displayName)))
	});
	const isAdded = (c: StaffCandidate) => existing.ids.has(c.id) || existing.names.has(nameKey(c.name));
	const chosen = $derived(candidates.filter((c) => selected.has(c.id) && !isAdded(c)));

	/** До першого імпорту довідник у базі порожній — назву бере вбудований. */
	const titleOf = (key: string) =>
		admin.subjects.find((s) => s.key === key)?.title ?? SUBJECT_CATALOG.find((s) => s.key === key)?.title ?? key;

	onMount(async () => {
		try {
			const masters = (await import('#lib/data/masters.index.json')).default;
			candidates = staffCandidates(masters);
			for (const c of candidates) if (c.checked) selected.add(c.id);
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося прочитати список викладачів сайту.';
		}
	});

	function toggle(id: string) {
		if (selected.has(id)) selected.delete(id);
		else selected.add(id);
	}

	function selectAll(on: boolean) {
		selected.clear();
		if (on) for (const c of candidates) if (c.listed) selected.add(c.id);
	}

	async function addSelected() {
		busy = true;
		errorMsg = null;
		const file = {
			format: IMPORT_FORMAT,
			version: IMPORT_VERSION,
			yearId: admin.yearId,
			teachers: chosen.map((c) => ({ id: c.id, name: c.name, shortName: c.shortName, subjects: c.subjects }))
		};
		try {
			const preview = await ratingsApi.adminImport({ file });
			if (preview.errors.length > 0) {
				errorMsg = preview.errors.join(' ');
				return;
			}
			await ratingsApi.adminImport({ file, apply: true, planHash: preview.hash });
			const count = preview.summary?.teachers.create ?? 0;
			await admin.loadAll({ silent: true });
			ondone(`Додано викладачів: ${count}`);
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося додати викладачів.';
		} finally {
			busy = false;
		}
	}
</script>

<div class="rt-card rt-stack" data-testid="ratings-admin-staff-picker-panel">
	<div class="rt-between">
		<strong>Викладачі із сайту</strong>
		<div class="rt-row">
			<button type="button" class="rt-btn" data-testid="ratings-admin-staff-all-btn" onclick={() => selectAll(true)}>Усіх зі сторінки</button>
			<button type="button" class="rt-btn" data-testid="ratings-admin-staff-none-btn" onclick={() => selectAll(false)}>Жодного</button>
		</div>
	</div>
	<p class="rt-muted" style="margin:0;">Позначені ті, хто веде уроки. Уже додані повторно не створюються.</p>

	{#if errorMsg}<p class="rt-banner rt-banner--err" role="alert" data-testid="ratings-admin-staff-error">{errorMsg}</p>{/if}

	<div class="rt-stack" style="max-height:420px;overflow:auto;">
		{#each candidates as c (c.id)}
			<label class="rt-row" style="align-items:flex-start;flex-wrap:nowrap;">
				<input
					type="checkbox"
					checked={isAdded(c) || selected.has(c.id)}
					disabled={isAdded(c)}
					onchange={() => toggle(c.id)}
					data-testid="ratings-admin-staff-{c.id}-checkbox"
				/>
				<span>
					<strong>{c.name}</strong>
					{#if isAdded(c)}<span class="rt-badge rt-badge--ok">вже додано</span>{/if}
					{#if !c.listed}<span class="rt-badge rt-badge--warn">без картки на сторінці</span>{/if}
					<span class="rt-muted" style="display:block;">
						{c.role || 'посаду не вказано'}{c.subjects.length ? ` · ${c.subjects.map(titleOf).join(', ')}` : ''}
					</span>
				</span>
			</label>
		{/each}
	</div>

	<div class="rt-row">
		<button
			type="button"
			class="rt-btn rt-btn--primary"
			disabled={busy || chosen.length === 0}
			data-testid="ratings-admin-staff-add-btn"
			onclick={addSelected}
		>
			Додати вибраних ({chosen.length})
		</button>
	</div>
</div>
