<script lang="ts">
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import { hasPrivateContactsViewerHint } from '$lib/services/privateContactsVisibility.svelte';

	interface Props {
		docId: string;
		tone?: 'galaxy' | 'admin';
		align?: 'center' | 'start';
	}

	let { docId, tone = 'admin', align = 'start' }: Props = $props();
	let privateContactsHint = $state(false);

	onMount(() => {
		if (browser) privateContactsHint = hasPrivateContactsViewerHint();
	});
</script>

{#if privateContactsHint && docId}
	{#await import('$lib/components/GraduatePrivateContacts.svelte') then { default: GraduatePrivateContacts }}
		<GraduatePrivateContacts {docId} {tone} {align} />
	{/await}
{/if}
