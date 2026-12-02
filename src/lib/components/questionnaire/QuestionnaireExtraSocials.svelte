<script lang="ts">
	import { Plus, Trash2 } from '@lucide/svelte';
	import type { SubmissionSocialEntry } from '#lib/schemas/submissions';

	interface Props {
		extraSocials: SubmissionSocialEntry[];
	}

	let { extraSocials = $bindable() }: Props = $props();
	let open = $state(false);
	let networkDraft = $state('');
	let urlDraft = $state('');

	function addSocial() {
		const net = networkDraft.trim();
		const url = urlDraft.trim();
		if (!net || !url || extraSocials.length >= 10) return;
		extraSocials = [...extraSocials, { network: net, url }];
		networkDraft = '';
		urlDraft = '';
	}

	function handleBuilderFocusOut(e: FocusEvent) {
		const next = e.relatedTarget as Node | null;
		if (next && (e.currentTarget as HTMLElement).contains(next)) return;
		if (networkDraft.trim() && urlDraft.trim()) addSocial();
	}
</script>

<div class="gq__field">
	{#if !open}
		<button
			type="button"
			class="gq__btn gq__btn--outline gq__btn--fit"
			onclick={() => (open = true)}
			data-testid="gq-add-social-toggle"
		>
			<Plus size={16} aria-hidden="true" />
			<span>Додати іншу соцмережу</span>
		</button>
	{:else}
		<span class="gq__label">Інші соцмережі (TikTok, LinkedIn, Threads тощо)</span>
		<div class="gq__play-builder" onfocusout={handleBuilderFocusOut}>
			<input
				type="text"
				maxlength="60"
				bind:value={networkDraft}
				placeholder="Назва (напр. TikTok)"
				class="gq__input"
				data-testid="gq-extra-social-network-input"
			/>
			<input
				type="text"
				maxlength="500"
				bind:value={urlDraft}
				placeholder="Посилання або @username"
				class="gq__input"
				onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addSocial())}
				data-testid="gq-extra-social-url-input"
			/>
			<button
				type="button"
				class="gq__btn gq__btn--outline"
				disabled={!networkDraft.trim() || !urlDraft.trim() || extraSocials.length >= 10}
				onclick={addSocial}
				data-testid="gq-extra-social-add-btn"
			>
				<Plus size={16} aria-hidden="true" />
				<span>Додати</span>
			</button>
		</div>
		{#if Boolean(networkDraft.trim()) !== Boolean(urlDraft.trim())}
			<small class="gq__hint">Заповніть обидва поля та натисніть «Додати»</small>
		{/if}
	{/if}

	{#if extraSocials.length > 0}
		<ul class="gq__items">
			{#each extraSocials as item, i (item.network + item.url + i)}
				<li>
					<span><strong>{item.network}:</strong> {item.url}</span>
					<button
						type="button"
						class="gq__del"
						aria-label="Видалити соцмережу {item.network}"
						onclick={() => (extraSocials = extraSocials.filter((_, idx) => idx !== i))}
						data-testid="gq-extra-social-del-{i}-btn"
					>
						<Trash2 size={14} aria-hidden="true" />
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>
