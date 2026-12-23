<script lang="ts">
	import ArticleForm from '#lib/components/admin/ArticleForm.svelte';
	import type { ArticleFormData } from '#lib/components/admin/ArticleForm.svelte';
	import { addArticle } from '#lib/services/admin-articles';
	import { toast } from '#lib/controllers/toast.svelte';
	import { authService } from '#lib/controllers/auth.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from 'svelte-i18n';
	import { get } from 'svelte/store';
	import { page } from '$app/state';
	import type { ContentType } from '#lib/services/articles';

	let submitting = $state(false);

	// Read initial type from URL query: ?type=article|page|page_project
	const urlType = page.url.searchParams.get('type');
	const initialType: ContentType = (urlType === 'page' || urlType === 'page_project') ? urlType : 'article';

	const initialCategory = initialType === 'article' ? 'news' : '';
	const initialDateMode = initialType === 'article' ? 'createdAt' as const : 'hidden' as const;

	// Без права створювати тут нема чого робити — і форма не має обіцяти запис.
	const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';
	$effect(() => {
		if (authService.loading || !authService.isAuthenticated) return;
		const perms = authService.profile?.projects?.[PROJECT_ID]?.permissions;
		if (authService.profile?.isSuperAdmin || perms?.canCreateArticles || perms?.canCreatePages) return;
		toast.error(get(t)('admin.content.noPermissionCreate'));
		goto(resolve('/admin/content'));
	});

	async function handleSubmit(data: ArticleFormData) {
		if (data.contentType !== 'article' && !data.slug.trim()) {
			toast.error(get(t)('admin.pages.slugRequired'));
			return false;
		}
		submitting = true;
		try {
			const { contentType, ...rest } = data;
			await addArticle({ ...rest, author: '', type: contentType });
			toast.success(get(t)('admin.editor.savedToast'));
			goto(resolve('/admin/content'));
		} catch (e: unknown) {
			toast.error(e instanceof Error ? e.message : get(t)('admin.editor.errorSave'));
			return false;
		} finally {
			submitting = false;
		}
	}
</script>

<ArticleForm
	mode="create"
	formId="new-content-form"
	{submitting}
	initialCategory={initialCategory}
	initialDateMode={initialDateMode}
	contentType={initialType}
	onsubmit={handleSubmit}
/>
