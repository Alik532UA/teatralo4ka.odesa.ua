<script lang="ts">
	import { onMount } from 'svelte';
	import { ratingsApi, type GroupCatalogEntry } from '../firebase/api.ts';
	import type { TeacherDataStore } from '../state/data.svelte.ts';
	import type { RatingsSession } from '../state/session.svelte.ts';

	interface Props {
		session: RatingsSession;
		store: TeacherDataStore;
		onDone: () => void;
	}
	let { session, store, onDone }: Props = $props();

	let allGroups = $state<GroupCatalogEntry[]>([]);
	let search = $state('');
	let saving = $state(false);
	let savedNote = $state<string | null>(null);
	let loadError = $state<string | null>(null);
	let saveError = $state<string | null>(null);
	let selected = $state<Record<string, boolean>>({});

	const mySubjects = $derived(session.profile?.subjects ?? []);

	onMount(async () => {
		const initial: Record<string, boolean> = {};
		for (const a of store.assignments) {
			if (a.status !== 'rejected') initial[`${a.groupId}|${a.subjectKey}`] = true;
		}
		selected = initial;
		try {
			// Використовуємо легкий callable-довідник без оцінок, імен учнів і readers.
			await store.yearReady;
			const res = await ratingsApi.listGroupCodes({ yearId: store.yearId });
			allGroups = res.groups;
		} catch {
			loadError = 'Не вдалося завантажити повний перелік груп — показано лише поточні.';
			allGroups = store.groups.map((g) => ({
				id: g.id,
				yearId: g.yearId,
				code: g.code,
				kind: g.kind,
				subjects: g.subjects
			}));
		}
	});

	const matchingGroups = $derived(
		allGroups.filter((g) => {
			if (search.trim() && !g.code.toLowerCase().includes(search.trim().toLowerCase())) return false;
			return g.subjects.some((s) => mySubjects.includes(s.key));
		})
	);

	async function toggle(groupId: string, subjectKey: string) {
		if (saving) return;
		const k = `${groupId}|${subjectKey}`;
		const prev = Boolean(selected[k]);
		selected = { ...selected, [k]: !prev };
		const res = await persist();
		if (!res.ok || res.ignoredRejected.includes(k)) {
			selected = { ...selected, [k]: prev };
		}
	}

	async function persist(): Promise<{ ok: boolean; ignoredRejected: string[] }> {
		saving = true;
		savedNote = null;
		saveError = null;
		try {
			const selections = Object.entries(selected)
				.filter(([, v]) => v)
				.map(([k]) => {
					const [groupId, subjectKey] = k.split('|');
					return { groupId, subjectKey };
				});
			const res = await ratingsApi.setMyGroups({ yearId: store.yearId, selections });
			const ignored = res.ignoredRejected ?? [];
			if (ignored.length > 0) {
				const nextSelected = { ...selected };
				for (const key of ignored) nextSelected[key] = false;
				selected = nextSelected;
				saveError = 'Частину обраних призначень раніше відхилено адміністратором — зверніться до нього для відновлення.';
				return { ok: true, ignoredRejected: ignored };
			}
			savedNote = 'Збережено';
			return { ok: true, ignoredRejected: [] };
		} catch (e) {
			saveError = e instanceof Error ? e.message : 'Не вдалося зберегти вибір груп. Перевірте зʼєднання.';
			return { ok: false, ignoredRejected: [] };
		} finally {
			saving = false;
		}
	}
</script>

<section class="rt-card rt-stack" data-testid="ratings-choose-groups-section">
	<div class="rt-between">
		<h2 class="rt-title" data-testid="ratings-choose-groups-title">Оберіть ваші групи</h2>
		{#if savedNote}<span class="rt-badge rt-badge--ok" data-testid="ratings-groups-saved-badge">✓ {savedNote}</span>{/if}
	</div>
	<p class="rt-muted" style="margin:0;">
		Позначте групи, у яких ви ведете свої предмети. Доступ з'являється одразу.
	</p>
	{#if loadError}
		<p class="rt-banner rt-banner--warn" style="margin:0;" data-testid="ratings-groups-error">{loadError}</p>
	{/if}
	{#if saveError}
		<p class="rt-banner rt-banner--err" role="alert" style="margin:0;" data-testid="ratings-groups-save-error">{saveError}</p>
	{/if}

	<input
		type="search"
		class="rt-input"
		placeholder="Пошук групи за кодом (напр. 6Т-18)"
		aria-label="Пошук групи"
		data-testid="ratings-groups-search-input"
		bind:value={search}
	/>

	{#each matchingGroups as g (g.id)}
		<div class="rt-card" style="margin:0;">
			<strong>{g.code}</strong>
			<div class="rt-row" style="margin-top:0.5rem;">
				{#each g.subjects.filter((s) => mySubjects.includes(s.key)) as subj (subj.key)}
					<label class="rt-row" style="min-height:44px;cursor:pointer;" data-testid="ratings-assign-label-{g.code}-{subj.key}">
						<input
							type="checkbox"
							disabled={saving}
							checked={Boolean(selected[`${g.id}|${subj.key}`])}
							onchange={() => toggle(g.id, subj.key)}
							data-testid="ratings-assign-checkbox-{g.code}-{subj.key}"
						/>
						{store.subjectTitle(subj.key)}
					</label>
				{/each}
			</div>
		</div>
	{/each}

	<div class="rt-card rt-stack" style="margin:0;">
		<strong>Індивідуальні предмети (слоти) — інші групи</strong>
		<div>
			<div class="rt-muted" style="font-size:0.85rem;margin-bottom:0.25rem;">Сценічне мовлення (індивідуальне)</div>
			<div class="rt-row">
				{#each allGroups as g (g.id)}
					<label class="rt-row" style="min-height:44px;cursor:pointer;" data-testid="ratings-ind-speech-group-label-{g.code}">
						<input
							type="checkbox"
							disabled={saving}
							checked={Boolean(selected[`${g.id}|slot:indSpeech`])}
							onchange={() => toggle(g.id, 'slot:indSpeech')}
							data-testid="ratings-ind-speech-group-checkbox-{g.code}"
						/>
						{g.code}
					</label>
				{/each}
			</div>
		</div>
		<div>
			<div class="rt-muted" style="font-size:0.85rem;margin-bottom:0.25rem;">Предмет за вибором</div>
			<div class="rt-row">
				{#each allGroups as g (g.id)}
					<label class="rt-row" style="min-height:44px;cursor:pointer;" data-testid="ratings-slot-group-label-{g.code}">
						<input
							type="checkbox"
							disabled={saving}
							checked={Boolean(selected[`${g.id}|slot:elective`])}
							onchange={() => toggle(g.id, 'slot:elective')}
							data-testid="ratings-slot-group-checkbox-{g.code}"
						/>
						{g.code}
					</label>
				{/each}
			</div>
		</div>
	</div>

	<button type="button" class="rt-btn rt-btn--primary" disabled={saving} data-testid="ratings-groups-done-btn" onclick={onDone}>
		Перейти до моїх груп
	</button>
</section>
