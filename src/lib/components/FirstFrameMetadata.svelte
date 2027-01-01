<script lang="ts">
	import { getStorageKey } from '#lib/config/storage';
</script>

<svelte:head>
	<meta name="theme-first-frame" content={getStorageKey('theme')} />
	<meta name="font-first-frame" content={getStorageKey('font')} />
	<meta name="scrollbar-first-frame" content={getStorageKey('scrollbarMode')} />
	<meta name="scrollbar-default-first-frame" content={getStorageKey('scrollbarModeDefault')} />
	<meta name="home-settings-first-frame" content={getStorageKey('homeSettings')} />
</svelte:head>
