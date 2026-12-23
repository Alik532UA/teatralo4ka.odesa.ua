<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { t } from 'svelte-i18n';

	const id = $derived(page.params.id);

	// Redirect to unified content route
	onMount(() => {
		// Раніше було `${base}/admin/content/${id}`, і без id виходила адреса
		// «.../undefined». resolve() вимагає рядок, тож випадок довелося назвати.
		goto(id ? resolve('/admin/content/[id]', { id }) : resolve('/admin/content'), {
			replace: true
		});
	});
</script>

<section class="container admin-page">
	<p role="status">{$t('admin.dashboard.loading')}</p>
</section>
