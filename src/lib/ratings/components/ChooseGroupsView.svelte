<script lang="ts">
	import { collection, getDocs, limit, query, where } from 'firebase/firestore';
	import { RATINGS_GROUPS_LIMIT } from '#lib/firebase/queryLimits';
	import { onMount } from 'svelte';
	import { ratingsApi } from '../firebase/api.ts';
	import { getRatingsFirebase } from '../firebase/client.ts';
	import type { GroupRecord, TeacherDataStore } from '../state/data.svelte.ts';
	import type { RatingsSession } from '../state/session.svelte.ts';

	interface Props {
		session: RatingsSession;
		store: TeacherDataStore;
		onDone: () => void;
	}
	let { session, store, onDone }: Props = $props();

	let allGroups = $state<GroupRecord[]>([]);
	let search = $state('');
	let saving = $state(false);
	let savedNote = $state<string | null>(null);
	let selected = $state<Record<string, boolean>>({});

	const mySubjects = $derived(session.profile?.subjects ?? []);

	onMount(async () => {
		const initial: Record<string, boolean> = {};
		for (const a of store.assignments) {
			if (a.status !== 'rejected') initial[`${a.groupId}|${a.subjectKey}`] = true;
		}
		selected = initial;
		try {
			// Для вибору груп читаємо лише ті групи, що вже доступні, + публічно прив'язані до проєкту
			const { db } = getRatingsFirebase();
			const snap = await getDocs(
				query(collection(db, 'groups'), where('yearId', '==', store.yearId), limit(RATINGS_GROUPS_LIMIT))
			);
			allGroups = snap.docs.map((d) => d.data() as GroupRecord).sort((a, b) => a.code.localeCompare(b.code, 'uk'));
		} catch {
			allGroups = [...store.groups];
		}
	});

	const matchingGroups = $derived(
		allGroups.filter((g) => {
			if (search.trim() && !g.code.toLowerCase().includes(search.trim().toLowerCase())) return false;
			return g.subjects.some((s) => mySubjects.includes(s.key));
		})
	);

	async function toggle(groupId: string, subjectKey: string) {
		const k = `${groupId}|${subjectKey}`;
		selected = { ...selected, [k]: !selected[k] };
		await persist();
	}

	async function persist() {
		saving = true;
		savedNote = null;
		try {
			const selections = Object.entries(selected)
				.filter(([, v]) => v)
				.map(([k]) => {
					const [groupId, subjectKey] = k.split('|');
					return { groupId, subjectKey };
				});
			await ratingsApi.setMyGroups({ yearId: store.yearId, selections });
			savedNote = 'Збережено';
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

	<div class="rt-card" style="margin:0;">
		<strong>Індивідуальне сценічне мовлення / Предмет за вибором — інші групи</strong>
		<div class="rt-row" style="margin-top:0.5rem;">
			{#each allGroups as g (g.id)}
				<label class="rt-row" style="min-height:44px;cursor:pointer;" data-testid="ratings-slot-group-label-{g.code}">
					<input
						type="checkbox"
						checked={Boolean(selected[`${g.id}|slot:elective`])}
						onchange={() => toggle(g.id, 'slot:elective')}
						data-testid="ratings-slot-group-checkbox-{g.code}"
					/>
					{g.code}
				</label>
			{/each}
		</div>
	</div>

	<button type="button" class="rt-btn rt-btn--primary" disabled={saving} data-testid="ratings-groups-done-btn" onclick={onDone}>
		Перейти до моїх груп
	</button>
</section>
