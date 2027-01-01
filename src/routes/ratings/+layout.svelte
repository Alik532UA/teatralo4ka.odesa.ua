<script lang="ts">
	import '#lib/ratings/styles/ratings.css';
	let { children } = $props();
</script>

<div class="rt-shell clears-logo" data-testid="ratings-app-container">
	{@render children()}
</div>
