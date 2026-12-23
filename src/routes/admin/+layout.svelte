<script lang="ts">
	import { authService } from '#lib/controllers/auth.svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { signOut } from 'firebase/auth';
	import { auth } from '#lib/firebase/config';
	import { t } from 'svelte-i18n';
	import AdminNav from '#lib/components/admin/AdminNav.svelte';
	import '#lib/styles/admin.css';

	let { children } = $props();

	async function handleLogout() {
		await signOut(auth);
		// Скидаємо стан самі, не чекаючи на onAuthStateChanged. Гачок таки
		// спрацює, але вже після переходу рядком нижче, а до того моменту
		// сторінка входу встигає намалюватися з профілем попереднього
		// адміністратора в шапці. Тости теж чужі — це сповіщення сесії, яка
		// щойно скінчилася.
		authService.reset();
		toast.reset();
		window.location.href = resolve('/admin/login');
	}

	// Клас на `body`, а не на обгортці: вікна адмінки переносяться в `body`.
	$effect(() => {
		document.body.classList.add('page-admin');
		return () => document.body.classList.remove('page-admin');
	});

	const isLoginPage = $derived(page.url.pathname.endsWith('/admin/login'));
	
	// Перевірка прав (для всіх сторінок окрім логіну)
	// Важливо: перевіряємо ТІЛЬКИ коли loading === false
	const isAccessDenied = $derived(!isLoginPage && !authService.loading && authService.isAuthenticated && !authService.isAuthorized);
</script>


<AdminNav onLogout={handleLogout} />

{#if authService.loading}
	<div class="admin-loading" role="status">
		<p>{$t('admin.accessDenied.checking')}</p>
	</div>
{:else if isAccessDenied}
	<section class="access-denied container">
		<div class="denied-card">
			<div class="denied-icon">🔒</div>
			<h1>{$t('admin.accessDenied.title')}</h1>
			<p>{$t('admin.accessDenied.description')}</p>
			
			<div class="denied-actions">
				<a href="https://t.me/alik532" target="_blank" rel="noopener noreferrer" class="btn btn-primary" data-testid="admin-access-denied-contact-btn">
					{$t('admin.accessDenied.contactIT')}
				</a>
				<button onclick={handleLogout} class="btn btn-outline" data-testid="admin-access-denied-logout-btn">
					{$t('admin.accessDenied.logout')}
				</button>
			</div>
		</div>
	</section>
{:else}
	{@render children()}
{/if}

<style>
	.admin-loading {
		min-height: 60dvh;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 600;
		color: var(--text-title);
	}

	.access-denied {
		min-height: 80dvh;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px;
	}

	.denied-card {
		background: var(--bg-card);
		padding: clamp(1.5rem, 8vw, 4rem);
		border-radius: 40px;
		box-shadow: 0 30px 60px rgba(0,0,0,0.1);
		text-align: center;
		max-width: 500px;
		width: 100%;
	}

	.denied-icon {
		font-size: 4rem;
		margin-bottom: 1.5rem;
	}

	h1 {
		font-family: var(--font-heading);
		color: var(--text-title);
		margin-bottom: 1rem;
	}

	p {
		color: var(--color-body-text);
		opacity: 0.8;
		line-height: 1.6;
		margin-bottom: 2.5rem;
	}

	.denied-actions {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.denied-actions :global(.btn) {
		width: 100%;
		justify-content: center;
	}
</style>
