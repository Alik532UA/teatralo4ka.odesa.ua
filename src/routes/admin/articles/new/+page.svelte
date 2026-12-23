<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { t } from 'svelte-i18n';

	// Redirect to unified content route
	onMount(() => {
		goto(resolve('/admin/content/new?type=article'), { replace: true });
	});
</script>

<section class="container admin-page">
	<p role="status">{$t('admin.dashboard.loading')}</p>
</section>
