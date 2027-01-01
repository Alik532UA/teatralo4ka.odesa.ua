<script lang="ts">
	/** Лише в `vite dev` на localhost: з якою базою зараз працює ця вкладка. */
	import { onMount } from 'svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import {
		canSwitchRatingsBackend,
		isRatingsLiveFromDev,
		RATINGS_EMULATOR_PORTS,
		RATINGS_FIREBASE_CONFIG,
		setRatingsLiveFromDev
	} from '../firebase/ratingsConfig.ts';

	let visible = $state(false);
	let live = $state(false);
	let problem = $state<string | null>(null);

	/** Найчастіші дві причини «нічого не працює» видно одразу, а не з консолі. */
	async function probe(): Promise<string | null> {
		if (!live) {
			try {
				await fetch(`http://127.0.0.1:${RATINGS_EMULATOR_PORTS.auth}/`, { mode: 'no-cors' });
				return null;
			} catch {
				return 'Емулятор не запущений: npm run emulators:ratings';
			}
		}
		try {
			const url = `https://identitytoolkit.googleapis.com/v1/projects?key=${RATINGS_FIREBASE_CONFIG.apiKey}`;
			const res = await fetch(url);
			return res.status === 403 ? 'Веб-ключ проєкту не дозволяє localhost (Google Cloud → Credentials).' : null;
		} catch {
			return 'Немає зв’язку з Firebase.';
		}
	}

	onMount(() => {
		visible = canSwitchRatingsBackend();
		if (!visible) return;
		live = isRatingsLiveFromDev();
		void probe().then((found) => (problem = found));
	});

	async function toggle() {
		if (live) {
			setRatingsLiveFromDev(false);
			return;
		}
		const agreed = await toast.confirm(
			'Перемкнути цю вкладку на СПРАВЖНЮ базу teatralo4ka? Зміни побачать викладачі, і це бойові дані учнів.'
		);
		if (agreed) setRatingsLiveFromDev(true);
	}
</script>

{#if visible}
	<div class="backend rt-no-print" class:backend--live={live} data-testid="ratings-backend-switch-banner">
		<strong>{live ? '⚠ Dev пише у СПРАВЖНЮ базу' : 'Dev: емулятор'}</strong>
		{#if problem}<span data-testid="ratings-backend-problem-message">{problem}</span>{/if}
		<button type="button" class="backend__btn" data-testid="ratings-backend-switch-btn" onclick={toggle}>
			{live ? 'Назад на емулятор' : 'На справжню базу'}
		</button>
	</div>
{/if}

<style>
	.backend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.25rem 0.75rem;
		padding: 0.25rem 0.75rem;
		font-size: 0.85rem;
		color: var(--text-main);
		background: var(--bg-surface);
		border-bottom: var(--hairline-width) solid var(--border-main);
	}
	.backend--live {
		background: #b91c1c;
		color: #fff;
	}
	.backend__btn {
		min-height: 32px;
		padding: 0 0.75rem;
		border: 1px solid currentColor;
		border-radius: 8px;
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
</style>
