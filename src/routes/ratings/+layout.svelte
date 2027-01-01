<script lang="ts">
	import { page } from '$app/state';
	import BackendSwitch from '#lib/ratings/components/BackendSwitch.svelte';
	import '#lib/ratings/styles/ratings.css';
	let { children } = $props();

	// Адмінка має власну шапку на всю ширину, тож колонку й відступ під логотип їй задає сторінка.
	const isAdminPage = $derived(page.route.id === '/ratings/admin');
</script>

<div class:rt-shell={!isAdminPage} class:clears-logo={!isAdminPage} data-testid="ratings-app-container">
	{#if !isAdminPage}<BackendSwitch />{/if}
	{@render children()}
</div>
