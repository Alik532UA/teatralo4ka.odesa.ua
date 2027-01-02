<script lang="ts">
	import { KeyRound, LockOpen, LogOut, MessageSquare, UserCheck, UserX } from '@lucide/svelte';
	import type { AdminRatingsStore, AdminTeacherRow } from './adminStore.svelte.ts';
	import { copyText } from './copyText.ts';
	import { inviteMessage, teacherState } from './teacherList.ts';

	interface Props {
		admin: AdminRatingsStore;
		teachers: AdminTeacherRow[];
		pins: Record<string, string>;
		busy: boolean;
		loginUrl: string;
		onissue: (teacherId: string) => void;
		onunlock: (teacherId: string) => void;
		onrevoke: (teacherId: string) => void;
		onactive: (teacherId: string, active: boolean) => void;
	}
	let { admin, teachers, pins, busy, loginUrl, onissue, onunlock, onrevoke, onactive }: Props = $props();

	const STATES = {
		ready: { text: 'може входити', tone: 'rt-badge--ok' },
		nopin: { text: 'без PIN', tone: 'rt-badge--warn' },
		off: { text: 'відключено', tone: 'rt-badge--err' }
	};
</script>

<div class="rt-table-wrap rt-table-wrap--sticky">
	<table class="rt-table rt-table--compact">
		<thead><tr><th>Викладач</th><th>Предмети</th><th>Вхід</th><th>PIN</th><th>Дії</th></tr></thead>
		<tbody>
			{#each teachers as t (t.id)}
				{@const state = STATES[teacherState(t)]}
				{@const subjects = t.subjects.map((k) => admin.subjectTitle(k)).join(', ') || '—'}
				{@const pin = pins[t.id]}
				<tr>
					<td>
						<strong class="rt-clamp1" title={t.displayName}>{t.displayName}</strong>
						<div class="rt-muted rt-clamp1">{t.id}</div>
					</td>
					<td class="rt-subjects"><div class="rt-clamp2" title={subjects}>{subjects}</div></td>
					<td class="rt-nowrap">
						<span class="rt-badge {state.tone}">{state.text}</span>
						{#if t.profileNeedsFix}<span class="rt-badge rt-badge--warn">уточнити</span>{/if}
					</td>
					<td class="rt-nowrap" data-testid="ratings-admin-row-pin-{t.id}-text">
						{#if pin}
							<button
								type="button"
								class="rt-btn rt-btn--sm rt-pin-code"
								title="Скопіювати PIN"
								data-testid="ratings-admin-copy-pin-{t.id}-btn"
								onclick={() => copyText(pin, 'PIN скопійовано в буфер обміну')}
							>{pin}</button>
							<button
								type="button"
								class="rt-btn rt-btn--sm rt-btn--ghost"
								title="Скопіювати повідомлення для викладача"
								aria-label="Скопіювати повідомлення з PIN для викладача"
								data-testid="ratings-admin-copy-invite-{t.id}-btn"
								onclick={() => copyText(inviteMessage(t.displayName, pin, loginUrl), 'Повідомлення з PIN скопійовано')}
							><MessageSquare size={16} aria-hidden="true" /></button>
						{:else if t.hasPin}<span class="rt-muted">старий, не видно</span>
						{:else}—{/if}
					</td>
					<td>
						<div class="rt-actions">
							<button type="button" class="rt-btn rt-btn--sm" disabled={busy} title={t.hasPin ? 'Новий PIN' : 'Видати PIN'} data-testid="ratings-admin-issue-{t.id}-btn" onclick={() => onissue(t.id)}>
								<KeyRound size={15} aria-hidden="true" /><span class="rt-actions__label">{t.hasPin ? 'Новий PIN' : 'Видати PIN'}</span>
							</button>
							<button type="button" class="rt-btn rt-btn--sm" disabled={busy} title="Зняти блокування після невдалих спроб" data-testid="ratings-admin-unlock-{t.id}-btn" onclick={() => onunlock(t.id)}>
								<LockOpen size={15} aria-hidden="true" /><span class="rt-actions__label">Розблок.</span>
							</button>
							<button type="button" class="rt-btn rt-btn--sm" disabled={busy} title="Вийти на всіх пристроях" data-testid="ratings-admin-revoke-{t.id}-btn" onclick={() => onrevoke(t.id)}>
								<LogOut size={15} aria-hidden="true" /><span class="rt-actions__label">Вийти скрізь</span>
							</button>
							<button type="button" class="rt-btn rt-btn--sm" class:rt-btn--danger={t.active} disabled={busy} title={t.active ? 'Відключити' : 'Активувати'} data-testid="ratings-admin-toggle-active-{t.id}-btn" onclick={() => onactive(t.id, !t.active)}>
								{#if t.active}<UserX size={15} aria-hidden="true" />{:else}<UserCheck size={15} aria-hidden="true" />{/if}
								<span class="rt-actions__label">{t.active ? 'Відключити' : 'Активувати'}</span>
							</button>
						</div>
					</td>
				</tr>
			{:else}
				<tr><td colspan="5" class="rt-muted">Нікого не знайдено: змініть пошук або фільтр.</td></tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.rt-pin-code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 1.05rem;
		letter-spacing: 0.1em;
	}
	.rt-subjects {
		min-width: 12rem;
	}
</style>
