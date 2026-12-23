<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { t } from 'svelte-i18n';

	// Старий окремий список: усе керування живе в `/admin/content`.
	onMount(() => {
		goto(resolve('/admin/content'), { replace: true });
	});
</script>

<section class="container admin-page">
	<p role="status">{$t('admin.dashboard.loading')}</p>
</section>
