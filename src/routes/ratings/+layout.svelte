<script lang="ts">
	import '#lib/ratings/styles/ratings.css';
	let { children } = $props();
</script>

<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="rt-shell" data-testid="ratings-app-container">
	{@render children()}
</div>
