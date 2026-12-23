<script lang="ts">
	import { authService } from '#lib/controllers/auth.svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getAdminArticleById, updateArticle } from '#lib/services/admin-articles';
	import { DEFAULT_MEDIA_SHAPE, type ArticleMediaItem, type MediaLayout, type MediaShape } from '#lib/utils/articleMedia';
	import { AppError, logError } from '#lib/services/firebaseErrors';
	import { onMount } from 'svelte';
	import type { Article, DateMode, ContentType } from '#lib/services/articles';
	import { t } from 'svelte-i18n';
	import { get } from 'svelte/store';
	import LoadFailed from '#lib/components/admin/LoadFailed.svelte';
	import ArticleForm, { type ArticleFormData } from '#lib/components/admin/ArticleForm.svelte';

	const id = $derived(page.params.id);
	let loading = $state(true);
	let saving = $state(false);
	let createdAtDate = $state<Date | null>(null);
	let updatedAtDate = $state<Date | null>(null);
	let contentType = $state<ContentType>('article');
	let articleData = $state<{
		category: string;
		slug: string;
		dateMode: DateMode;
		customDateStr: string;
		sortOrder?: number;
		differentCovers: boolean;
		differentVideos: boolean;
		differentExternalUrls: boolean;
		media: ArticleMediaItem[];
		mediaShape: MediaShape;
		mediaLayout: MediaLayout;
		translations: {
			uk: { title: string; content: string; isPublished: boolean; coverUrl: string; videoUrl: string; contentFormat: 'markdown' | 'html'; externalUrl: string };
			en: { title: string; content: string; isPublished: boolean; coverUrl: string; videoUrl: string; contentFormat: 'markdown' | 'html'; externalUrl: string };
		};
	} | null>(null);

	$effect(() => {
		if (!authService.loading) {
			if (!authService.isAuthenticated) {
				goto(resolve('/admin/login'));
			} else {
				const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';
				const profile = authService.profile;
				const isSuperAdmin = profile?.isSuperAdmin === true;
				const perms = profile?.projects?.[PROJECT_ID]?.permissions;
				const canEditArticles = isSuperAdmin || perms?.canEditArticles === true;
				const canEditPages = isSuperAdmin || perms?.canEditPages === true;
				
				if (!canEditArticles && !canEditPages) {
					toast.error(get(t)('admin.content.noPermissionEdit'));
					goto(resolve('/admin/content'));
				}
			}
		}
	});

	function toDateObj(val: unknown): Date | null {
		if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => unknown }).toDate === 'function') {
			const d = (val as { toDate: () => unknown }).toDate();
			if (d instanceof Date) return d;
		}
		if (val instanceof Date) return val;
		return null;
	}

	/** Мітка статті на мить відкриття: за нею запис бачить, чи не змінив її хтось. */
	let openedAt: unknown = null;
	/** Текст, який не записався, бо статтю тим часом змінили. */
	let conflict = $state.raw<ArticleFormData | null>(null);
	let loadFailed = $state(false);

	async function load() {
		if (!id) { goto(resolve('/admin/content')); return; }
		loading = true;
		loadFailed = false;
		conflict = null;
		try {
			showArticle(await getAdminArticleById(id as string));
		} catch (e: unknown) {
			logError(e);
			loadFailed = true;
		} finally {
			loading = false;
		}
	}

	onMount(load);

	function showArticle(article: Article | null) {
		if (article) {
			openedAt = article.updatedAt;
			contentType = article.type || 'article';
			const translations = {
				uk: { coverUrl: '', videoUrl: '', contentFormat: 'markdown' as const, externalUrl: '', ...article.translations?.uk } as { title: string; content: string; isPublished: boolean; coverUrl: string; videoUrl: string; contentFormat: 'markdown' | 'html'; externalUrl: string },
				en: { coverUrl: '', videoUrl: '', contentFormat: 'markdown' as const, externalUrl: '', ...article.translations?.en } as { title: string; content: string; isPublished: boolean; coverUrl: string; videoUrl: string; contentFormat: 'markdown' | 'html'; externalUrl: string }
			};
			const customDate = toDateObj(article.customDate);
			articleData = {
				category: article.category,
				slug: article.slug ?? '',
				dateMode: article.dateMode || (contentType === 'article' ? 'createdAt' : 'hidden'),
				customDateStr: customDate
					? customDate.toISOString().split('T')[0]
					: new Date().toISOString().split('T')[0],
				sortOrder: article.sortOrder,
				differentCovers: translations.uk.coverUrl !== translations.en.coverUrl,
				differentVideos: translations.uk.videoUrl !== translations.en.videoUrl,
				differentExternalUrls: translations.uk.externalUrl !== translations.en.externalUrl,
				/*
				 * Медіа беруться з УКРАЇНСЬКОГО перекладу: форма редагує один
				 * перелік на обидві мови (розбір — у `ArticleMediaEditor`), і
				 * зберігає його теж в обидва. Порожньо тут означає стару статтю з
				 * однією обкладинкою — форма добере її зі старих полів сама.
				 */
				media: article.translations?.uk?.media ?? [],
				mediaShape: article.mediaShape ?? DEFAULT_MEDIA_SHAPE,
				mediaLayout: article.mediaLayout ?? 'column',
				translations,
			};
			const createdDate = toDateObj(article.createdAt);
			if (createdDate) createdAtDate = createdDate;
			const updatedDate = toDateObj(article.updatedAt);
			if (updatedDate) updatedAtDate = updatedDate;
		} else {
			toast.error(get(t)('admin.editor.errorNotFound'));
			goto(resolve('/admin/content'));
		}
	}

	async function handleSubmit(data: ArticleFormData) {
		return save(data, openedAt);
	}

	/** Без `expected` запис іде поверх чужої версії — лише на пряме прохання. */
	async function save(data: ArticleFormData, expected?: unknown) {
		if (!id) return;
		if (data.contentType !== 'article' && !data.slug.trim()) {
			toast.error(get(t)('admin.pages.slugRequired'));
			return false;
		}
		saving = true;
		try {
			const { contentType, ...rest } = data;
			await updateArticle(id as string, { ...rest, type: contentType }, expected);
			toast.success($t('admin.dashboard.saveSuccess'));
			goto(resolve('/admin/content'));
		} catch (e: unknown) {
			logError(e);
			if (e instanceof AppError && e.key === 'error.conflict') conflict = data;
			else toast.error(e instanceof Error ? e.message : get(t)('admin.editor.errorUpdate'));
			return false;
		} finally {
			saving = false;
		}
	}
</script>

{#if loading}
	<section class="container admin-page">
		<div role="status" style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 400px; gap: 1rem;">
			<div class="loader"></div>
			<p>{$t('admin.articles.loading')}</p>
		</div>
	</section>
{:else if loadFailed}
	<section class="container admin-page">
		<LoadFailed message={$t('error.loadFailed')} onretry={load} testIdPrefix="admin-article-edit" />
	</section>
{:else if articleData}
	{#if conflict}
		{@const mine = conflict}
		<section class="container conflict admin-card admin-panel" role="alert" data-testid="admin-article-edit-conflict-message">
			<p>{$t('error.conflict')}</p>
			<div class="conflict__actions">
				<button type="button" class="btn btn-outline" onclick={load} data-testid="admin-article-edit-conflict-reload-btn">{$t('admin.editor.conflictReload')}</button>
				<button type="button" class="btn btn-primary" disabled={saving} onclick={() => save(mine)} data-testid="admin-article-edit-conflict-overwrite-btn">{$t('admin.editor.conflictOverwrite')}</button>
			</div>
		</section>
	{/if}
	<ArticleForm
		mode="edit"
		formId="edit-content-form"
		submitting={saving}
		{createdAtDate}
		{updatedAtDate}
		initialCategory={articleData.category}
		initialSlug={articleData.slug}
		initialDateMode={articleData.dateMode}
		initialCustomDateStr={articleData.customDateStr}
		initialSortOrder={articleData.sortOrder}
		initialDifferentCovers={articleData.differentCovers}
		initialDifferentExternalUrls={articleData.differentExternalUrls}
		initialTranslations={articleData.translations}
		initialMedia={articleData.media}
		initialMediaShape={articleData.mediaShape}
		initialMediaLayout={articleData.mediaLayout}
		{contentType}
		onsubmit={handleSubmit}
	/>
{/if}

<style>
	.conflict {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.conflict__actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}

	.loader {
		width: 48px;
		height: 48px;
		border: 5px solid var(--color-ocean);
		border-bottom-color: transparent;
		border-radius: 50%;
		display: inline-block;
		box-sizing: border-box;
		animation: rotation 1s linear infinite;
	}

	@keyframes rotation {
		0% { transform: rotate(0deg); }
		100% { transform: rotate(360deg); }
	}
</style>
