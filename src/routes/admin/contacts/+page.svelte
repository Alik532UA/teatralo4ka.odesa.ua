<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		Download,
		ExternalLink,
		Eye,
		FileSpreadsheet,
		Loader2,
		Pencil,
		Plus,
		RefreshCw,
		Trash2
	} from '@lucide/svelte';
	import { t } from 'svelte-i18n';
	import { authService } from '#lib/controllers/auth.svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { resolvePersonByRef, type PersonCategory } from '#lib/data/personLookup';
	import { ADMIN_CONTACTS_PAGE_SIZE } from '#lib/firebase/queryLimits';
	import { localeFromPath, localizedPath } from '#lib/i18n/routing';
	import type { GraduateContact } from '#lib/schemas/graduateContacts';
	import { graduateContactsService } from '#lib/services/graduateContacts.svelte';
	import { privateContactsVisibility } from '#lib/services/privateContactsVisibility.svelte';
	import { canViewGraduateContacts } from '#lib/services/userProfile';
	import { downloadGraduateContactsCsv } from '#lib/utils/graduateContactsCsv';
	import {
		contactNeedsQuestionnaire,
		filterAndSortContacts,
		masterFilterOptions,
		type ContactFilterMode,
		type ContactSortMode
	} from '#lib/utils/graduateContactsView';
	import { personRoleBadge } from '#lib/utils/personLabels';
	import { welcomeMessage } from '#lib/utils/welcomeMessage';
	import ContactActionChips from '#lib/components/ContactActionChips.svelte';
	import ContactWelcomeButton from '#lib/components/admin/ContactWelcomeButton.svelte';
	import ContactEditForm from '#lib/components/admin/ContactEditForm.svelte';
	import ContactsControls from '#lib/components/admin/ContactsControls.svelte';
	import ContactsCsvImport from '#lib/components/admin/ContactsCsvImport.svelte';

	const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';

	const canView = $derived(canViewGraduateContacts(authService.profile, PROJECT_ID));

	let items = $state<GraduateContact[]>([]);
	let loading = $state(true);
	let loadingMore = $state(false);
	let hasMore = $state(false);
	let nextCursor = $state<unknown | null>(null);
	let errorMsg = $state('');
	let queryText = $state('');
	let filterMode = $state<ContactFilterMode>('all');
	let categoryFilter = $state<PersonCategory | ''>('');
	let masterFilter = $state('');
	let sortMode = $state<ContactSortMode>('name-asc');
	let showCsvImport = $state(false);
	let exportingCsv = $state(false);
	let editingItem = $state<GraduateContact | null | undefined>(undefined);

	/* Картки — порціями: сто сорок на телефоні були тридцятьма екранами. */
	const BATCH = 24;
	let shown = $state(BATCH);
	$effect(() => {
		void [queryText, filterMode, categoryFilter, masterFilter, sortMode];
		shown = BATCH;
	});

	$effect(() => {
		if (!authService.loading && !authService.isAuthenticated) {
			goto(resolve('/admin/login'));
		}
	});

	async function load() {
		loading = true;
		errorMsg = '';
		try {
			const res = await graduateContactsService.listPage({ pageSize: ADMIN_CONTACTS_PAGE_SIZE });
			items = res.items;
			nextCursor = res.nextCursor;
			hasMore = res.hasMore;
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : $t('admin.contacts.loadError');
		} finally {
			loading = false;
		}
	}

	async function loadMore() {
		if (!hasMore || !nextCursor || loadingMore) return;
		loadingMore = true;
		errorMsg = '';
		try {
			const res = await graduateContactsService.listPage({
				pageSize: ADMIN_CONTACTS_PAGE_SIZE,
				cursor: nextCursor
			});
			const seen = new Set(items.map((i) => i.id));
			items = [...items, ...res.items.filter((i) => !seen.has(i.id))];
			nextCursor = res.nextCursor;
			hasMore = res.hasMore;
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : $t('admin.contacts.loadError');
		} finally {
			loadingMore = false;
		}
	}

	async function loadAllRemaining() {
		if (!hasMore || loadingMore) return;
		loadingMore = true;
		errorMsg = '';
		try {
			while (hasMore && nextCursor) {
				const res = await graduateContactsService.listPage({
					pageSize: ADMIN_CONTACTS_PAGE_SIZE,
					cursor: nextCursor
				});
				const seen = new Set(items.map((i) => i.id));
				items = [...items, ...res.items.filter((i) => !seen.has(i.id))];
				nextCursor = res.nextCursor;
				hasMore = res.hasMore;
			}
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : $t('admin.contacts.loadError');
		} finally {
			loadingMore = false;
		}
	}

	$effect(() => {
		if (!authService.loading && authService.isAuthenticated && canView) {
			void load();
		}
	});

	const filterCounts = $derived({
		all: items.length,
		phone: items.filter((i) => i.phones.length > 0).length,
		telegram: items.filter((i) => i.telegrams.length > 0).length,
		'no-form': items.filter((i) => contactNeedsQuestionnaire(i)).length,
		unlinked: items.filter((i) => !resolvePersonByRef(i)).length
	});

	const masters = $derived(masterFilterOptions(items));

	const filtered = $derived(
		filterAndSortContacts(items, { filterMode, categoryFilter, masterId: masterFilter, queryText, sortMode })
	);

	function profileHref(item: GraduateContact): string | null {
		const path = resolvePersonByRef(item)?.profilePath;
		return path ? localizedPath(path, localeFromPath(page.url.pathname)) : null;
	}

	async function handleExportCsv() {
		if (exportingCsv || loading) return;
		exportingCsv = true;
		try {
			if (hasMore) await loadAllRemaining();
			if (errorMsg) return toast.error(errorMsg);
			if (filtered.length === 0) return toast.info($t('admin.contacts.exportCsvEmpty'));
			downloadGraduateContactsCsv(filtered);
			toast.success($t('admin.contacts.exportCsvDone', { values: { count: filtered.length } }));
		} finally {
			exportingCsv = false;
		}
	}

	async function handleDelete(item: GraduateContact) {
		if (!item.id) return;
		if (!(await toast.confirm($t('admin.contacts.confirmDelete', { values: { name: item.name } })))) return;
		try {
			await graduateContactsService.remove(item.id, item.graduateId);
			items = items.filter((x) => x.id !== item.id);
			toast.success($t('admin.contacts.deleted'));
		} catch (e) {
			toast.error(e instanceof Error ? e.message : $t('admin.contacts.deleteError'));
		}
	}
</script>

<section class="contacts-page admin-page container" data-testid="admin-contacts-section">
	<div class="ch-head">
		<div class="ch-head__left">
			<h1>{$t('admin.contacts.title')}</h1>
			{#if !loading}<span class="ch-count">{items.length}{hasMore ? '+' : ''}</span>{/if}
		</div>

		{#if canView}
			<div class="ch-head__actions">
				<button type="button" class="btn btn-primary btn-sm" onclick={() => { editingItem = null; showCsvImport = false; }}>
					<Plus size={16} aria-hidden="true" /><span>{$t('admin.contacts.add')}</span>
				</button>
				<button type="button" class="btn btn-outline btn-sm" onclick={() => { showCsvImport = !showCsvImport; editingItem = undefined; }}>
					<FileSpreadsheet size={16} aria-hidden="true" /><span>{$t('admin.contacts.importCsv')}</span>
				</button>
				<button
					type="button"
					class="btn btn-outline btn-sm"
					onclick={handleExportCsv}
					disabled={loading || exportingCsv}
					data-testid="admin-contacts-export-csv-btn"
				>
					<Download size={16} aria-hidden="true" />
					<span>{exportingCsv ? $t('admin.contacts.exportingCsv') : $t('admin.contacts.exportCsv')}</span>
				</button>
				<button type="button" class="btn btn-outline btn-sm" onclick={load} disabled={loading} aria-label={$t('admin.contacts.refresh')}>
					<RefreshCw size={16} aria-hidden="true" />
				</button>
			</div>
		{/if}
	</div>

	{#if authService.loading}
		<p>{$t('admin.contacts.checkingAccess')}</p>
	{:else if !canView}
		<p class="ch-error">{$t('admin.contacts.noAccess')}</p>
	{:else}
		<label class="ch-visibility-card switch-label" data-testid="admin-contacts-visibility-checkbox">
			<input
				type="checkbox"
				class="switch-input"
				checked={privateContactsVisibility.visible}
				onchange={(e) => privateContactsVisibility.setVisible(e.currentTarget.checked)}
			/>
			<span class="switch-slider"></span>
			<Eye size={18} aria-hidden="true" />
			<div>
				<strong>{$t('admin.contacts.visibilityTitle')}</strong>
				<p>{$t('admin.contacts.visibilityDesc')}</p>
			</div>
		</label>

		{#if showCsvImport}
			<ContactsCsvImport onImported={load} onClose={() => (showCsvImport = false)} />
		{/if}

		{#if editingItem !== undefined}
			<ContactEditForm
				initial={editingItem}
				existingContacts={items}
				onSaved={async () => { editingItem = undefined; await load(); }}
				onCancel={() => (editingItem = undefined)}
			/>
		{/if}

		<ContactsControls
			bind:queryText
			bind:filterMode
			bind:categoryFilter
			bind:masterFilter
			bind:sortMode
			{filterCounts}
			{masters}
		/>

		{#if hasMore && !loading}
			<div class="ch-partial-banner" data-testid="admin-contacts-partial-banner">
				<span>{$t('admin.contacts.partialNotice', { values: { count: items.length } })}</span>
				<div class="ch-partial-banner__actions">
					<button type="button" class="btn btn-outline btn-sm" disabled={loadingMore} onclick={loadMore} data-testid="admin-contacts-load-more-btn">
						{$t('admin.contacts.loadMore')}
					</button>
					<button type="button" class="btn btn-outline btn-sm" disabled={loadingMore} onclick={loadAllRemaining} data-testid="admin-contacts-load-all-btn">
						{$t('admin.contacts.loadAll')}
					</button>
				</div>
			</div>
		{/if}

		{#if errorMsg}<p class="ch-error">{errorMsg}</p>{/if}

		{#if loading}
			<div class="ch-loading"><Loader2 size={22} class="spinner" aria-hidden="true" /><span>{$t('admin.contacts.loading')}</span></div>
		{:else if filtered.length === 0}
			<p class="ch-empty">{$t('admin.contacts.empty')}</p>
		{:else}
			<div class="ch-list">
				{#each filtered.slice(0, shown) as item (item.id)}
					{@const person = resolvePersonByRef(item)}
					{@const href = profileHref(item)}
					{@const welcome = welcomeMessage(person)}
					<article class="ch-card" data-testid="admin-contact-row">
						<div class="ch-card__top">
							<div class="ch-person">
								{#if person?.avatarUrl}
									<img
										src={person.avatarUrl}
										alt=""
										width="36"
										height="36"
										loading="lazy"
										class="ch-avatar"
									/>
								{:else}
									<span class="ch-avatar-fallback" aria-hidden="true">{item.name.slice(0, 1).toUpperCase()}</span>
								{/if}
								<div class="ch-person__meta">
									{#if href}
										<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
										<a {href} target="_blank" rel="noopener noreferrer" class="ch-name-link">
											{item.name}<ExternalLink size={12} class="ch-name-icon" aria-hidden="true" />
										</a>
									{:else}
										<strong class="ch-name-plain">{item.name}</strong>
									{/if}
									<div class="ch-sub">
										{#if person}
											<span class="ch-year">{personRoleBadge(person, $t)}</span>
											{#if person.visibility === 'direct'}
												<span class="ch-tag ch-tag--direct">{$t('admin.contacts.badgeDirect')}</span>
											{/if}
										{:else}
											<span class="ch-tag">{$t('admin.contacts.unlinkedTag')}</span>
										{/if}
									</div>
								</div>
							</div>
							<div class="ch-card__btns">
								{#if welcome}<ContactWelcomeButton text={welcome} />{/if}
								<button type="button" class="ch-icon-btn" onclick={() => { editingItem = item; showCsvImport = false; }} aria-label={$t('admin.contacts.edit')} title={$t('admin.contacts.edit')}>
									<Pencil size={15} aria-hidden="true" />
								</button>
								<button type="button" class="ch-icon-btn ch-icon-btn--danger" onclick={() => handleDelete(item)} aria-label={$t('admin.contacts.delete')} title={$t('admin.contacts.delete')}>
									<Trash2 size={15} aria-hidden="true" />
								</button>
							</div>
						</div>

						<ContactActionChips
							phones={item.phones}
							telegrams={item.telegrams}
							hiddenTelegramPhones={item.hiddenTelegramPhones}
							testIdPrefix="admin-contact"
							draft={welcome}
						/>

						{#if item.note}
							<p class="ch-note">{item.note}</p>
						{/if}
					</article>
				{/each}
			</div>

			{#if filtered.length > shown}
				<div class="ch-load-more">
					<button type="button" class="btn btn-outline" onclick={() => (shown += BATCH)} data-testid="admin-contacts-show-more-btn">{$t('admin.content.showMore', { values: { count: filtered.length - shown } })}</button>
				</div>
			{:else if hasMore}
				<div class="ch-load-more">
					<button type="button" class="btn btn-outline" disabled={loadingMore} onclick={loadMore}>
						{loadingMore ? $t('admin.contacts.loading') : $t('admin.contacts.loadMore')}
					</button>
				</div>
			{/if}
		{/if}
	{/if}
</section>

<style>
	.ch-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem; }
	.ch-head__left, .ch-head__actions { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
	.ch-head h1 { margin: 0; }
	.ch-count {
		padding: 0.15rem 0.6rem; border-radius: 9999px; font-weight: 700; font-size: 0.85rem;
		background: color-mix(in srgb, var(--accent-primary) 16%, var(--bg-card)); color: var(--accent-text);
	}
	.ch-visibility-card {
		position: relative; display: flex; align-items: center; gap: 0.85rem; padding: 0.9rem 1.1rem;
		border-radius: 1rem; border: var(--hairline-width) solid var(--border-main); background: var(--bg-card);
		margin-bottom: 1.25rem; cursor: pointer;
	}
	.ch-visibility-card:focus-within .switch-slider {
		outline: 2px solid var(--accent-primary);
		outline-offset: 2px;
	}
	.ch-visibility-card p { margin: 0.2rem 0 0; font-size: 0.85rem; opacity: 0.78; font-weight: 400; }
	.ch-partial-banner {
		display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem;
		padding: 0.7rem 1rem; border-radius: 0.85rem; margin-bottom: 1rem;
		border: 1px dashed var(--warning-color); background: color-mix(in srgb, var(--warning-color) 10%, var(--bg-card));
		font-size: 0.88rem;
	}
	.ch-partial-banner__actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.ch-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr)); gap: 0.85rem; }
	.ch-card {
		background: var(--bg-card); border: var(--hairline-width) solid var(--border-main);
		border-radius: 1rem; padding: 0.95rem 1rem; display: flex; flex-direction: column; gap: 0.65rem;
		transition: border-color 0.15s ease;
	}
	.ch-card:hover { border-color: color-mix(in srgb, var(--accent-primary) 45%, var(--border-main)); }
	.ch-card__top { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.65rem; }
	.ch-person { display: flex; align-items: center; gap: 0.65rem; flex: 1; min-width: 0; }
	.ch-avatar { width: 36px; height: 36px; border-radius: 9999px; object-fit: cover; flex-shrink: 0; border: var(--hairline-width) solid var(--border-main); }
	.ch-avatar-fallback {
		display: inline-grid; place-items: center; width: 36px; height: 36px; border-radius: 9999px; flex-shrink: 0;
		font-weight: 700; font-size: 0.9rem; background: color-mix(in srgb, var(--accent-primary) 16%, transparent); color: var(--accent-text);
	}
	.ch-person__meta { display: flex; flex-direction: column; gap: 0.14rem; min-width: 0; }
	.ch-name-link {
		display: inline; line-height: 1.3; font-weight: 700; font-size: 0.96rem;
		color: var(--text-title); text-decoration: none; overflow-wrap: anywhere;
	}
	.ch-name-link :global(.ch-name-icon) { display: inline; vertical-align: -0.1em; margin-left: 0.28rem; opacity: 0.85; }
	.ch-name-link:hover { color: var(--accent-text); text-decoration: underline; }
	.ch-name-plain { font-size: 0.96rem; line-height: 1.3; color: var(--text-title); overflow-wrap: anywhere; }
	.ch-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
	.ch-year { font-size: 0.75rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
	.ch-tag { font-size: 0.72rem; padding: 0.08rem 0.45rem; border-radius: 9999px; background: color-mix(in srgb, var(--warning-color) 18%, transparent); color: var(--warning-color); }
	.ch-tag--direct { background: color-mix(in srgb, var(--text-muted) 15%, transparent); color: var(--text-muted); }
	.ch-card__btns { display: flex; flex-wrap: nowrap; flex-shrink: 0; gap: 0.9rem; align-items: center; }
	.ch-icon-btn {
		display: inline-grid; place-items: center; width: 2.1rem; height: 2.1rem; border-radius: 9999px;
		border: var(--hairline-width) solid var(--border-main); background: transparent; color: var(--text-main); cursor: pointer;
		transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
	}
	.ch-icon-btn:hover {
		border-color: var(--accent-primary);
		background: color-mix(in srgb, var(--accent-primary) 12%, transparent);
		color: var(--accent-text);
	}
	.ch-icon-btn--danger { color: var(--status-danger); }
	.ch-icon-btn--danger:hover {
		border-color: var(--status-danger);
		background: color-mix(in srgb, var(--status-danger) 12%, transparent);
		color: var(--status-danger);
	}
	.ch-note { margin: 0; font-size: 0.82rem; opacity: 0.8; }
	.ch-error { color: var(--status-danger); }
	.ch-loading { display: flex; align-items: center; gap: 0.6rem; padding: 1.5rem 0; }
	.ch-load-more { display: flex; justify-content: center; margin-top: 1.5rem; }
</style>
