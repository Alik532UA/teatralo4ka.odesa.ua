<script lang="ts">
	import { User } from '@lucide/svelte';
	import { graduatePhoto, type GraduateIndexEntry } from '#lib/data/graduates';

	import { findSubmissionPerson, type SubmissionIdentity } from '#lib/services/submissionPerson';

	/** Обличчя людини з реєстру сайту; без фото чи без сторінки — силует. */
	interface Props {
		/** Заявка, для якої шукати людину; замість неї можна передати вже знайдену. */
		item?: SubmissionIdentity;
		person?: GraduateIndexEntry | null;
		size?: number;
	}

	let { item, person: found, size = 40 }: Props = $props();
	const person = $derived(found ?? (item ? findSubmissionPerson(item) : null));
</script>

<span class="subs-avatar" style="--size: {size}px">
	{#if person?.hasPhoto}
		<img src={graduatePhoto(person.slug, 192)} alt="" width="192" height="192" loading="lazy" />
	{:else}
		<User size={Math.round(size * 0.55)} aria-hidden="true" />
	{/if}
</span>

<style>
	.subs-avatar {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		overflow: hidden;
		border: var(--hairline-width) solid var(--border-main);
		background: var(--bg-surface);
		color: var(--text-muted);
	}

	.subs-avatar img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
