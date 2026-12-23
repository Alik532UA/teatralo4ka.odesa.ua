<script lang="ts">
	import { Check, FileSpreadsheet, Upload, X } from '@lucide/svelte';
	import { t } from 'svelte-i18n';
	import { getPersonByKey, type PersonEntry } from '#lib/data/personLookup';
	import { parseGraduateContactsCsv, type CsvContactDraft } from '#lib/utils/graduateContactsCsv';
	import { graduateContactsService } from '#lib/services/graduateContacts.svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import PersonPicker from './PersonPicker.svelte';

	interface Props {
		onImported: () => Promise<void> | void;
		onClose: () => void;
	}

	const PREVIEW_PAGE_SIZE = 100;

	let { onImported, onClose }: Props = $props();

	let drafts = $state<(CsvContactDraft & { selected: boolean })[]>([]);
	let importing = $state(false);
	let progress = $state({ done: 0, total: 0 });
	let showOnlyUnmatched = $state(false);
	/** Рядки, які не записалися: лишаються на екрані, щоб їх можна було виправити. */
	let skippedNames = $state<string[]>([]);
	let visibleLimit = $state(PREVIEW_PAGE_SIZE);

	const filteredDrafts = $derived(
		showOnlyUnmatched ? drafts.filter((d) => !d.personKey) : drafts
	);
	const visibleDrafts = $derived(filteredDrafts.slice(0, visibleLimit));
	const remainingDrafts = $derived(Math.max(0, filteredDrafts.length - visibleDrafts.length));
	const selectedCount = $derived(drafts.filter((d) => d.selected).length);
	const unmatchedCount = $derived(drafts.filter((d) => !d.personKey).length);

	async function handleFileChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		const text = await file.text();
		loadCsvText(text);
	}

	function loadCsvText(text: string) {
		const parsed = parseGraduateContactsCsv(text);
		drafts = parsed.map((d) => ({ ...d, selected: true }));
		visibleLimit = PREVIEW_PAGE_SIZE;
		if (parsed.length === 0) {
			toast.error($t('admin.contacts.csvEmpty'));
		}
	}

	function assignPerson(key: string, nextKey: string, picked?: PersonEntry) {
		const person = picked ?? getPersonByKey(nextKey);
		drafts = drafts.map((d) =>
			d.key === key
				? {
						...d,
						personKey: person?.key ?? '',
						entityType: person?.entityType,
						entityId: person?.entityId,
						graduateId: person?.graduateId ?? '',
						name: person?.name ?? d.csvName,
						matchKind: person ? 'manual' : 'unmatched'
					}
				: d
		);
	}

	async function runImport() {
		const chosen = drafts.filter((d) => d.selected);
		if (chosen.length === 0) return;
		importing = true;
		progress = { done: 0, total: chosen.length };
		try {
			const { saved, skipped } = await graduateContactsService.importBatch(
				chosen.map((item) => ({
					entityType: item.entityType,
					entityId: item.entityId,
					graduateId: item.graduateId || undefined,
					name: item.name,
					phones: item.phones,
					telegrams: item.telegrams,
					note: item.note,
					source: 'csv' as const
				})),
				(done, total) => {
					progress = { done, total };
				}
			);
			await onImported();
			toast.success($t('admin.contacts.csvImportDone', { values: { count: saved } }));
			skippedNames = skipped.map((row) => chosen[row - 1].csvName);
			if (skipped.length === 0) onClose();
			else drafts = skipped.map((row) => chosen[row - 1]);
		} catch (e) {
			toast.error(e instanceof Error ? e.message : $t('admin.contacts.csvImportError'));
		} finally {
			importing = false;
		}
	}
</script>

<section class="csv-box" data-testid="admin-contacts-csv-section">
	<div class="csv-box__head">
		<div class="csv-box__title">
			<FileSpreadsheet size={20} aria-hidden="true" />
			<h2>{$t('admin.contacts.csvTitle')}</h2>
		</div>
		<button
			type="button"
			class="close-btn csv-close"
			onclick={onClose}
			aria-label={$t('common.close')}
			title={$t('common.close')}
			data-testid="admin-contacts-csv-close-btn"
		>
			<X size={17} aria-hidden="true" />
		</button>
	</div>

	<p class="csv-box__hint">{$t('admin.contacts.csvHint')}</p>

	<label class="csv-upload">
		<Upload size={18} aria-hidden="true" />
		<span>{$t('admin.contacts.csvPickFile')}</span>
		<input type="file" accept=".csv,text/csv" onchange={handleFileChange} />
	</label>

	{#if drafts.length > 0}
		<div class="csv-stats">
			<span>{$t('admin.contacts.csvFound')} <strong>{drafts.length}</strong></span>
			<span>{$t('admin.contacts.csvLinked')} <strong>{drafts.length - unmatchedCount}</strong></span>
			<span>{$t('admin.contacts.csvUnlinked')} <strong>{unmatchedCount}</strong></span>
			<label class="csv-filter switch-label">
				<input
					type="checkbox"
					class="switch-input"
					bind:checked={showOnlyUnmatched}
					onchange={() => (visibleLimit = PREVIEW_PAGE_SIZE)}
				/>
				<span class="switch-slider"></span>
				<span>{$t('admin.contacts.csvOnlyUnmatched')}</span>
			</label>
		</div>

		<div class="csv-list">
			{#each visibleDrafts as item (item.key)}
				<div class="csv-row" class:is-unmatched={!item.personKey}>
					<input
						type="checkbox"
						class="custom-checkbox"
						bind:checked={item.selected}
						aria-label={$t('admin.contacts.csvImportAria', { values: { name: item.name } })}
					/>
					<div class="csv-row__info">
						<div class="csv-row__names">
							<strong>{item.csvName}</strong>
							{#if item.personKey}
								<span class="csv-badge csv-badge--ok">
									<Check size={12} aria-hidden="true" /> {item.name}
								</span>
							{:else}
								<span class="csv-badge csv-badge--warn">{$t('admin.contacts.unlinkedTag')}</span>
							{/if}
						</div>
						<div class="csv-row__vals">
							{#each item.phones as phone (phone)}<code>{phone}</code>{/each}
							{#each item.telegrams as tg (tg)}<code>@{tg}</code>{/each}
							{#if item.note}<span class="csv-row__note">{item.note}</span>{/if}
						</div>
						<PersonPicker
							compact
							value={item.personKey}
							onchange={(nextKey, person) => assignPerson(item.key, nextKey, person)}
						/>
					</div>
				</div>
			{/each}
		</div>

		{#if skippedNames.length > 0}
			<p class="csv-skipped" role="alert" data-testid="admin-contacts-csv-skipped-message">
				{$t('admin.contacts.csvImportSkipped', { values: { count: skippedNames.length } })}
				{skippedNames.join(', ')}
			</p>
		{/if}

		<div class="csv-footer">
			{#if remainingDrafts > 0}
				<button
					type="button"
					class="btn btn-outline btn-sm"
					onclick={() => (visibleLimit += PREVIEW_PAGE_SIZE)}
				>
					{$t('admin.contacts.csvShowMore', { values: { remaining: remainingDrafts } })}
				</button>
			{/if}
			<button
				type="button"
				class="btn btn-primary"
				disabled={importing || selectedCount === 0}
				onclick={runImport}
				data-testid="admin-contacts-csv-submit-btn"
			>
				{#if importing}
					{$t('admin.contacts.csvImportProgress', { values: { done: progress.done, total: progress.total } })}
				{:else}
					{$t('admin.contacts.csvImportSubmit', { values: { count: selectedCount } })}
				{/if}
			</button>
		</div>
	{/if}
</section>

<style>
	.csv-skipped {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.csv-box {
		background: var(--bg-card);
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 1.25rem;
		padding: 1.25rem;
		margin-bottom: 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
	}
	.csv-box__head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
	.csv-box__title { display: flex; align-items: center; gap: 0.5rem; }
	.csv-box__title h2 { margin: 0; font-size: 1.15rem; }
	.csv-box__hint { margin: 0; font-size: 0.9rem; opacity: 0.8; }
	.csv-upload {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		align-self: flex-start;
		padding: 0.65rem 1rem;
		border-radius: 0.85rem;
		border: 1px dashed var(--accent-primary);
		cursor: pointer;
		font-weight: 600;
	}
	.csv-upload input { display: none; }
	.csv-stats { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; font-size: 0.9rem; }
	.csv-filter { position: relative; display: inline-flex; align-items: center; gap: 0.5rem; margin-left: auto; cursor: pointer; }
	.csv-filter:focus-within .switch-slider { outline: 2px solid var(--accent-primary); outline-offset: 2px; }
	.csv-list { max-height: 420px; overflow-y: auto; display: flex; flex-direction: column; gap: 0.5rem; }
	.csv-row {
		display: flex;
		gap: 0.75rem;
		align-items: flex-start;
		padding: 0.65rem 0.75rem;
		border-radius: 0.85rem;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-page);
	}
	.csv-row.is-unmatched { border-color: var(--warning-color); }
	.csv-row__info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.35rem; }
	.csv-row__names { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
	.csv-row__vals { display: flex; flex-wrap: wrap; gap: 0.4rem; font-size: 0.85rem; }
	.csv-row__vals code { padding: 0.1rem 0.4rem; border-radius: 0.35rem; background: var(--bg-card); }
	.csv-row__note { opacity: 0.75; }
	.csv-badge {
		display: inline-flex; align-items: center; gap: 0.25rem;
		font-size: 0.75rem; font-weight: 600; padding: 0.1rem 0.45rem; border-radius: 9999px;
	}
	.csv-badge--ok { background: color-mix(in srgb, var(--status-success) 16%, transparent); color: var(--status-success); }
	.csv-badge--warn { background: color-mix(in srgb, var(--warning-color) 18%, transparent); color: var(--warning-color); }
	.csv-close { width: 2.2rem; height: 2.2rem; flex-shrink: 0; }
	.csv-footer { display: flex; justify-content: flex-end; gap: 0.65rem; flex-wrap: wrap; align-items: center; }
</style>
