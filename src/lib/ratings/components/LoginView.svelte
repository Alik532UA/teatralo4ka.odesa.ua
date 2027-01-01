<script lang="ts">
	import { doc, getDoc } from 'firebase/firestore';
	import { onMount } from 'svelte';
	import { getRatingsFirebase } from '../firebase/client.ts';
	import { PIN_ALPHABET } from '../schemas/index.ts';
	import type { RatingsSession } from '../state/session.svelte.ts';

	interface Props {
		session: RatingsSession;
		onSuccess: () => void;
	}
	let { session, onSuccess }: Props = $props();

	let roster = $state<Array<{ id: string; name: string }>>([]);
	let loadingRoster = $state(true);
	let rosterError = $state<string | null>(null);
	let query = $state('');
	let selected = $state<{ id: string; name: string } | null>(null);
	let pin = $state('');
	let sharedDevice = $state(false);

	const normalizeSearch = (s: string) => s.toLowerCase().replace(/['’ʼ`]/g, '');

	const filtered = $derived(
		roster.filter((t) => normalizeSearch(t.name).includes(normalizeSearch(query.trim())))
	);

	onMount(async () => {
		try {
			const { db } = getRatingsFirebase();
			const snap = await getDoc(doc(db, 'public', 'loginRoster'));
			if (snap.exists()) {
				const raw = snap.data().teachers;
				if (Array.isArray(raw)) {
					roster = raw
						.filter((x): x is { id: string; name: string } => typeof x?.id === 'string' && typeof x?.name === 'string')
						.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
				}
			}
		} catch {
			rosterError = 'Не вдалося завантажити список викладачів. Перевірте зʼєднання.';
		} finally {
			loadingRoster = false;
		}
	});

	function pickTeacher(t: { id: string; name: string }) {
		selected = t;
		pin = '';
		session.loginError = null;
		session.restoreLockout(t.id);
	}

	function onPinInput(e: Event) {
		const el = e.currentTarget as HTMLInputElement;
		const filteredChars = [...el.value.toUpperCase()].filter((ch) => PIN_ALPHABET.includes(ch)).slice(0, 6);
		pin = filteredChars.join('');
		el.value = pin;
	}

	async function submit(e: Event) {
		e.preventDefault();
		if (!selected || pin.length !== 6 || session.lockoutRemainingMs > 0 || session.busy) return;
		const ok = await session.login(selected.id, pin, sharedDevice);
		if (ok) onSuccess();
	}
</script>

<section class="rt-card" data-testid="ratings-login-section">
	{#if !selected}
		<h2 class="rt-title" style="margin-bottom:0.65rem;" data-testid="ratings-login-title">Оберіть себе</h2>
		<input
			type="search"
			class="rt-input"
			placeholder="Пошук за прізвищем"
			aria-label="Пошук викладача за прізвищем"
			data-testid="ratings-roster-search-input"
			bind:value={query}
		/>

		{#if loadingRoster}
			<p class="rt-muted" data-testid="ratings-roster-spinner">Завантаження списку…</p>
		{:else if rosterError}
			<p class="rt-banner rt-banner--err" role="alert" data-testid="ratings-roster-error">{rosterError}</p>
		{:else if filtered.length === 0}
			<p class="rt-muted" data-testid="ratings-roster-empty-text">Нікого не знайдено. Якщо вас тут немає, вам ще не видали PIN.</p>
		{:else}
			<div class="rt-stack" style="margin-top:0.75rem;" data-testid="ratings-roster-list">
				{#each filtered as t (t.id)}
					<button
						type="button"
						class="rt-btn"
						style="justify-content:flex-start;"
						data-testid="ratings-teacher-btn-{t.id}"
						onclick={() => pickTeacher(t)}
					>
						▸ {t.name}
					</button>
				{/each}
			</div>
		{/if}
		<p style="margin:1rem 0 0;">
			<a class="rt-link" href="https://t.me/alik532" target="_blank" rel="noopener noreferrer" data-testid="ratings-no-pin-link">
				Немає PIN? Напишіть Аліку →
			</a>
		</p>
	{:else}
		<form class="rt-stack" onsubmit={submit} data-testid="ratings-pin-form">
			<div class="rt-row">
				<button type="button" class="rt-btn rt-btn--ghost" data-testid="ratings-back-roster-btn" onclick={() => (selected = null)}>
					← Назад
				</button>
				<strong>{selected.name}</strong>
			</div>

			<label for="rt-pin-field" data-testid="ratings-pin-label">Введіть PIN (6 цифр)</label>
			<input
				id="rt-pin-field"
				type="text"
				class="rt-input rt-pin-input"
				inputmode="numeric"
				autocomplete="one-time-code"
				spellcheck="false"
				placeholder="______"
				value={pin}
				oninput={onPinInput}
				data-testid="ratings-pin-input"
			/>

			<label class="rt-row" style="font-size:0.9rem;" data-testid="ratings-shared-label">
				<input type="checkbox" bind:checked={sharedDevice} data-testid="ratings-shared-checkbox" />
				Це чужий або спільний пристрій (не запам'ятовувати вхід)
			</label>

			{#if session.lockoutRemainingMs > 0}
				<p class="rt-banner rt-banner--warn" role="alert" data-testid="ratings-lockout-warning">
					Забагато невдалих спроб. Спробуйте ще раз через <strong>{session.lockoutText}</strong>.
				</p>
			{:else if session.loginError}
				<p class="rt-banner rt-banner--err" role="alert" data-testid="ratings-login-error">{session.loginError}</p>
			{/if}

			<button
				type="submit"
				class="rt-btn rt-btn--primary"
				disabled={pin.length !== 6 || session.lockoutRemainingMs > 0 || session.busy}
				data-testid="ratings-submit-pin-btn"
			>
				{session.busy ? 'Вхід…' : 'Увійти'}
			</button>

			<a class="rt-link" href="https://t.me/alik532" target="_blank" rel="noopener noreferrer" data-testid="ratings-pin-help-link">
				Немає PIN? Напишіть Аліку →
			</a>
		</form>
	{/if}
</section>
