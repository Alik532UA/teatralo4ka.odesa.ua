<script lang="ts">
	import { Check, FileSpreadsheet, Upload, X } from 'lucide-svelte';
	import { t } from 'svelte-i18n';
	import graduatesIndex from '$lib/data/graduates.index.json';
	import type { GraduateIndexEntry } from '$lib/data/graduates';
	import { parseGraduateContactsCsv, type CsvContactDraft } from '$lib/utils/graduateContactsCsv';
	import { graduateContactsService } from '$lib/services/graduateContacts.svelte';
	import { toast } from '$lib/controllers/toast.svelte';
	import GraduatePicker from './GraduatePicker.svelte';

	interface Props {
		onImported: () => Promise<void> | void;
		onClose: () => void;
	}

	let { onImported, onClose }: Props = $props();

	const BY_ID = new Map((graduatesIndex as GraduateIndexEntry[]).map((g) => [g.id, g]));

	let drafts = $state<(CsvContactDraft & { selected: boolean })[]>([]);
	let importing = $state(false);
	let progress = $state({ done: 0, total: 0 });
	let showOnlyUnmatched = $state(false);

	const visibleDrafts = $derived(
		showOnlyUnmatched ? drafts.filter((d) => !d.graduateId) : drafts
	);
	const selectedCount = $derived(drafts.filter((d) => d.selected).length);
	const unmatchedCount = $derived(drafts.filter((d) => !d.graduateId).length);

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
		if (parsed.length === 0) {
			toast.error('У файлі не знайдено жодного контакту.');
		}
	}

	function assignGraduate(key: string, graduateId: string) {
		const grad = graduateId ? BY_ID.get(graduateId) : undefined;
		drafts = drafts.map((d) =>
			d.key === key
				? {
						...d,
						graduateId,
						name: grad?.name ?? d.csvName,
						matchKind: graduateId ? 'manual' : 'unmatched'
					}
				: d
		);
	}

	async function runImport() {
		const chosen = drafts.filter((d) => d.selected);
		if (chosen.length === 0) return;
		importing = true;
		progress = { done: 0, total: chosen.length };
		let saved = 0;
		let failed = 0;
		try {
			const CHUNK = 8;
			for (let i = 0; i < chosen.length; i += CHUNK) {
				const slice = chosen.slice(i, i + CHUNK);
				const results = await Promise.allSettled(
					slice.map((item) =>
						graduateContactsService.save({
							graduateId: item.graduateId || undefined,
							name: item.name,
							phones: item.phones,
							telegrams: item.telegrams,
							note: item.note,
							source: 'csv'
						})
					)
				);
				for (const r of results) {
					if (r.status === 'fulfilled') saved++;
					else failed++;
				}
				progress = { done: Math.min(i + slice.length, chosen.length), total: chosen.length };
			}
			await onImported();
			if (failed === 0) {
				toast.success(`Імпортовано контактів: ${saved}`);
				onClose();
			} else {
				toast.error(`Збережено ${saved}, помилок: ${failed}`);
			}
		} finally {
			importing = false;
		}
	}
</script>

<section class="csv-box" data-testid="admin-contacts-csv-section">
	<div class="csv-box__head">
		<div class="csv-box__title">
			<FileSpreadsheet size={20} aria-hidden="true" />
			<h2>Імпорт контактів із CSV</h2>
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

	<p class="csv-box__hint">
		Підтримуються і сирі вивантаження Google Forms, і очищений файл із колонкою <code>graduateId</code>.
		Номери без коду країни автоматично отримують <code>+380</code>.
	</p>

	<label class="csv-upload">
		<Upload size={18} aria-hidden="true" />
		<span>Обрати CSV-файл із компʼютера</span>
		<input type="file" accept=".csv,text/csv" onchange={handleFileChange} />
	</label>

	{#if drafts.length > 0}
		<div class="csv-stats">
			<span>Знайдено: <strong>{drafts.length}</strong></span>
			<span>Привʼязано: <strong>{drafts.length - unmatchedCount}</strong></span>
			<span>Без профілю: <strong>{unmatchedCount}</strong></span>
			<label class="csv-filter switch-label">
				<input type="checkbox" class="switch-input" bind:checked={showOnlyUnmatched} />
				<span class="switch-slider"></span>
				<span>Лише незіставлені</span>
			</label>
		</div>

		<div class="csv-list">
			{#each visibleDrafts as item (item.key)}
				<div class="csv-row" class:is-unmatched={!item.graduateId}>
					<input
						type="checkbox"
						class="custom-checkbox"
						bind:checked={item.selected}
						aria-label={`Імпортувати ${item.name}`}
					/>
					<div class="csv-row__info">
						<div class="csv-row__names">
							<strong>{item.csvName}</strong>
							{#if item.graduateId}
								<span class="csv-badge csv-badge--ok">
									<Check size={12} aria-hidden="true" /> {item.name}
								</span>
							{:else}
								<span class="csv-badge csv-badge--warn">Не привʼязано</span>
							{/if}
						</div>
						<div class="csv-row__vals">
							{#each item.phones as phone (phone)}<code>{phone}</code>{/each}
							{#each item.telegrams as tg (tg)}<code>@{tg}</code>{/each}
							{#if item.note}<span class="csv-row__note">{item.note}</span>{/if}
						</div>
						<GraduatePicker
							compact
							value={item.graduateId}
							onchange={(nextId) => assignGraduate(item.key, nextId)}
						/>
					</div>
				</div>
			{/each}
		</div>

		<div class="csv-footer">
			<button
				type="button"
				class="btn btn-primary"
				disabled={importing || selectedCount === 0}
				onclick={runImport}
				data-testid="admin-contacts-csv-submit-btn"
			>
				{#if importing}
					Збереження {progress.done} / {progress.total}…
				{:else}
					Імпортувати у Firebase ({selectedCount})
				{/if}
			</button>
		</div>
	{/if}
</section>

<style>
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
	.csv-row.is-unmatched { border-color: #f59e0b; }
	.csv-row__info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.35rem; }
	.csv-row__names { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
	.csv-row__vals { display: flex; flex-wrap: wrap; gap: 0.4rem; font-size: 0.85rem; }
	.csv-row__vals code { padding: 0.1rem 0.4rem; border-radius: 0.35rem; background: var(--bg-card); }
	.csv-row__note { opacity: 0.75; }
	.csv-badge {
		display: inline-flex; align-items: center; gap: 0.25rem;
		font-size: 0.75rem; font-weight: 600; padding: 0.1rem 0.45rem; border-radius: 9999px;
	}
	.csv-badge--ok { background: rgb(34 197 94 / 0.16); color: #16a34a; }
	.csv-badge--warn { background: rgb(245 158 11 / 0.18); color: #d97706; }
	.csv-close { width: 2.2rem; height: 2.2rem; flex-shrink: 0; }
	.csv-footer { display: flex; justify-content: flex-end; }
</style>
