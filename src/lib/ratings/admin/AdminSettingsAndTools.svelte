<script lang="ts">
	import { toast } from '#lib/controllers/toast.svelte';
	import { ratingsApi } from '../firebase/api.ts';
	import type { AdminRatingsStore } from './adminStore.svelte.ts';

	interface Props {
		admin: AdminRatingsStore;
		mode: 'settings' | 'tools';
	}
	let { admin, mode }: Props = $props();

	let busy = $state(false);
	let notice = $state<string | null>(null);
	let errorMsg = $state<string | null>(null);
	let recalcPreview = $state<{ totalCells: number; changedCount: number; diffHash?: string; diffs: Array<Record<string, unknown>> } | null>(null);
	let integrityList = $state<string[] | null>(null);
	let naThresholdDraft = $state<number | null>(null);
	let directorDraft = $state<string | null>(null);
	let deputyDraft = $state<string | null>(null);
	const naThreshold = $derived(naThresholdDraft ?? Number(admin.yearDoc?.naThreshold ?? 4));
	const director = $derived(directorDraft ?? String(admin.cardsSettings.director ?? 'Олена ТКАЧ'));
	const deputy = $derived(deputyDraft ?? String(admin.cardsSettings.deputy ?? 'Оксана ПАНЧЕНКО'));

	const s1Frozen = $derived(Boolean((admin.yearDoc?.semesters as Record<string, { frozen?: boolean }> | undefined)?.['1']?.frozen));
	const s2Frozen = $derived(Boolean((admin.yearDoc?.semesters as Record<string, { frozen?: boolean }> | undefined)?.['2']?.frozen));

	async function toggleFreeze(sem: 1 | 2, frozen: boolean) {
		const question = frozen
			? `Закрити семестр ${sem} (${admin.yearId})? Викладачі не зможуть міняти оцінки.`
			: `Відкрити семестр ${sem} (${admin.yearId}) для змін?`;
		if (!(await toast.confirm(question))) return;
		busy = true;
		errorMsg = null;
		try {
			await ratingsApi.adminFreezeSemester({ yearId: admin.yearId, semester: sem, frozen });
			notice = `Семестр ${sem} ${frozen ? 'закрито' : 'відкрито'}`;
			await admin.refreshYear();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося змінити стан семестру.';
		} finally {
			busy = false;
		}
	}

	async function saveSettings() {
		if (!Number.isInteger(naThreshold) || naThreshold < 1 || naThreshold > 12) {
			errorMsg = 'Поріг NA має бути цілим числом від 1 до 12.';
			return;
		}
		if (!director.trim() || !deputy.trim()) {
			errorMsg = 'Імена директора та заступника не можуть бути порожніми.';
			return;
		}
		busy = true;
		errorMsg = null;
		const thresholdChanged = naThreshold !== Number(admin.yearDoc?.naThreshold ?? 4);
		try {
			await ratingsApi.adminUpdateSettings({ target: 'year', yearId: admin.yearId, patch: { naThreshold } });
			await ratingsApi.adminUpdateSettings({ target: 'cards', patch: { director: director.trim(), deputy: deputy.trim() } });
			naThresholdDraft = null;
			directorDraft = null;
			deputyDraft = null;
			notice = thresholdChanged
				? 'Налаштування збережено. Не забудьте виконати перерахунок підсумкових у розділі «Інструменти».'
				: 'Налаштування збережено';
			await admin.refreshYear();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося зберегти налаштування.';
		} finally {
			busy = false;
		}
	}

	async function runRecalc(dryRun: boolean) {
		busy = true;
		errorMsg = null;
		try {
			const res = await ratingsApi.adminRecalculate({
				yearId: admin.yearId,
				dryRun,
				...(dryRun ? {} : { expectedDiffHash: recalcPreview?.diffHash })
			});
			recalcPreview = res;
			notice = dryRun
				? `Попередній перегляд: зміниться ${res.changedCount} із ${res.totalCells} клітинок (хеш ${res.diffHash ?? '—'}).`
				: `Перераховано! Змінено ${res.changedCount} клітинок.`;
			if (!dryRun) await admin.loadAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося виконати перерахунок.';
		} finally {
			busy = false;
		}
	}

	async function runBackup() {
		busy = true;
		errorMsg = null;
		try {
			const res = await ratingsApi.adminTriggerBackup({});
			notice = `Резерв створено: ${res.path}`;
			await admin.refreshBackups();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Не вдалося створити резервну копію.';
		} finally {
			busy = false;
		}
	}
</script>

{#if mode === 'settings'}
	<section class="rt-stack" data-testid="ratings-admin-settings-section">
		<h2 class="rt-title">Налаштування року ({admin.yearId})</h2>
		{#if notice}<p class="rt-banner">{notice}</p>{/if}
		{#if errorMsg}<p class="rt-banner rt-banner--err" role="alert">{errorMsg}</p>{/if}

		<div class="rt-card rt-stack">
			<strong>Заморожування семестрів</strong>
			<div class="rt-row">
				<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-freeze-s1-btn" onclick={() => toggleFreeze(1, !s1Frozen)}>
					I семестр: {s1Frozen ? 'Закритий (відкрити)' : 'Відкритий (закрити)'}
				</button>
				<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-freeze-s2-btn" onclick={() => toggleFreeze(2, !s2Frozen)}>
					II семестр: {s2Frozen ? 'Закритий (відкрити)' : 'Відкритий (закрити)'}
				</button>
			</div>
		</div>

		<div class="rt-card rt-stack">
			<label for="rt-na-thr">Поріг NA (1–12)</label>
			<input id="rt-na-thr" type="number" class="rt-input" style="max-width:120px;" min="1" max="12" value={naThreshold} oninput={(e) => (naThresholdDraft = Number((e.currentTarget as HTMLInputElement).value))} data-testid="ratings-na-threshold-input" />
			<label for="rt-dir">Директор (табель)</label>
			<input id="rt-dir" type="text" class="rt-input" value={director} oninput={(e) => (directorDraft = (e.currentTarget as HTMLInputElement).value)} data-testid="ratings-director-input" />
			<label for="rt-dep">Заступник директора (табель)</label>
			<input id="rt-dep" type="text" class="rt-input" value={deputy} oninput={(e) => (deputyDraft = (e.currentTarget as HTMLInputElement).value)} data-testid="ratings-deputy-input" />
			<div>
				<button type="button" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-save-settings-btn" onclick={saveSettings}>Зберегти</button>
			</div>
		</div>
	</section>
{:else}
	<section class="rt-stack" data-testid="ratings-admin-tools-section">
		<h2 class="rt-title">Інструменти</h2>
		{#if notice}<p class="rt-banner">{notice}</p>{/if}
		{#if errorMsg}<p class="rt-banner rt-banner--err" role="alert">{errorMsg}</p>{/if}

		<div class="rt-card rt-stack">
			<strong>Перерахунок підсумкових</strong>
			<div class="rt-row">
				<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-recalc-preview-btn" onclick={() => runRecalc(true)}>Попередній перегляд</button>
				<button type="button" class="rt-btn rt-btn--primary" disabled={busy || !recalcPreview || recalcPreview.changedCount === 0} data-testid="ratings-recalc-apply-btn" onclick={() => runRecalc(false)}>Застосувати перерахунок</button>
			</div>
			{#if recalcPreview && recalcPreview.diffs.length > 0}
				<pre style="font-size:0.78rem;overflow:auto;max-height:220px;">{JSON.stringify(recalcPreview.diffs, null, 2)}</pre>
			{/if}
		</div>

		<div class="rt-card rt-stack">
			<strong>Перевірка цілісності</strong>
			<div><button type="button" class="rt-btn" data-testid="ratings-integrity-btn" onclick={() => (integrityList = admin.integrityIssues())}>Перевірити</button></div>
			{#if integrityList}
				{#if integrityList.length === 0}
					<p class="rt-badge rt-badge--ok">✓ Проблем не знайдено</p>
				{:else}
					<ul>{#each integrityList as item (item)}<li>{item}</li>{/each}</ul>
				{/if}
			{/if}
		</div>

		<div class="rt-card rt-stack">
			<strong>Резервні копії</strong>
			<div><button type="button" class="rt-btn" disabled={busy} data-testid="ratings-backup-now-btn" onclick={runBackup}>Створити резерв зараз</button></div>
		</div>
	</section>
{/if}
