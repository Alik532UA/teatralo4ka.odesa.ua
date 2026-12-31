<script lang="ts">
	import type { TeacherDataStore } from '../state/data.svelte.ts';
	import type { RatingsSession } from '../state/session.svelte.ts';

	interface Props {
		session: RatingsSession;
		store: TeacherDataStore;
		onConfirmed: () => void;
	}
	let { session, store, onConfirmed }: Props = $props();

	let reportedError = $state(false);
	let busy = $state(false);

	const subjectsList = $derived(session.profile?.subjects ?? []);

	async function handleYes() {
		busy = true;
		try {
			await session.confirmProfile(true);
			onConfirmed();
		} finally {
			busy = false;
		}
	}

	async function handleNo() {
		busy = true;
		try {
			await session.confirmProfile(false);
			reportedError = true;
		} finally {
			busy = false;
		}
	}
</script>

<section class="rt-card rt-stack" data-testid="ratings-confirm-profile-section">
	{#if reportedError || subjectsList.length === 0}
		<h2 class="rt-title" data-testid="ratings-profile-fix-title">Потрібне уточнення предметів</h2>
		<p data-testid="ratings-profile-fix-text">
			Напишіть Аліку в Telegram — він виправить список ваших предметів у системі. Сесія збережена.
		</p>
		<div class="rt-row">
			<a
				class="rt-btn rt-btn--primary"
				href="https://t.me/alik532"
				target="_blank"
				rel="noopener noreferrer"
				data-testid="ratings-telegram-link"
			>
				Написати Аліку в Telegram
			</a>
			{#if subjectsList.length > 0}
				<button type="button" class="rt-btn" data-testid="ratings-confirm-return-btn" onclick={() => (reportedError = false)}>
					Повернутися
				</button>
			{/if}
		</div>
	{:else}
		<h2 class="rt-title" data-testid="ratings-confirm-title">Це ви?</h2>
		<p data-testid="ratings-confirm-name-value">
			Ви — <strong>{session.profile?.displayName}</strong>.
		</p>
		<p data-testid="ratings-confirm-subjects-value">
			Ваші предмети:
			<strong>{subjectsList.map((k) => store.subjectTitle(k)).join(', ')}</strong>.
		</p>
		<div class="rt-row">
			<button type="button" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-confirm-yes-btn" onclick={handleYes}>
				Так, правильно
			</button>
			<button type="button" class="rt-btn" disabled={busy} data-testid="ratings-confirm-no-btn" onclick={handleNo}>
				Ні, є помилка
			</button>
		</div>
	{/if}
</section>
