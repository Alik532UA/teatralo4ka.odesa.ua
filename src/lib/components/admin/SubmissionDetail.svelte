<script lang="ts">
	import { CheckCircle2, Copy, ExternalLink, Trash2, XCircle } from '@lucide/svelte';
	import SubmissionContactChips from '#lib/components/admin/SubmissionContactChips.svelte';
	import {
		SUBMISSION_DEPARTMENT_LABELS,
		formatSubmissionAsProfileJson,
		formatSubmissionAsText,
		formatSubmissionDate
	} from '#lib/services/submissions';
	import { isSafeUrl } from '#lib/utils/safeUrl';
	import type { GraduateSubmission, SubmissionStatus } from '#lib/schemas/submissions';

	interface Props {
		selected: GraduateSubmission;
		noteDraft: string;
		busyId: string | null;
		copiedMsg: string;
		onNoteChange: (val: string) => void;
		onSetStatus: (item: GraduateSubmission, status: SubmissionStatus) => void;
		onRemove: (item: GraduateSubmission) => void;
		onCopy: (text: string, label: string) => void;
	}

	let {
		selected, noteDraft, busyId, copiedMsg,
		onNoteChange, onSetStatus, onRemove, onCopy
	}: Props = $props();

	const STATUS_LABELS: Record<SubmissionStatus, string> = {
		new: 'Нова',
		approved: 'Оброблено',
		rejected: 'Відхилено'
	};
	const createdLabel = $derived(formatSubmissionDate(selected.createdAt));
</script>

{#snippet externalLinkOrText(url: string, iconSize: number)}
	{#if isSafeUrl(url)}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a href={url} target="_blank" rel="noopener noreferrer">{url} <ExternalLink size={iconSize} aria-hidden="true" /></a>
	{:else}
		<span>{url}</span>
	{/if}
{/snippet}

<article class="subs-detail">
	<header class="subs-detail__header">
		<div>
			<h2>{selected.name}</h2>
			<p class="subs-detail__sub">
				<span class="badge badge--{selected.status}">{STATUS_LABELS[selected.status]}</span>
				· {selected.variant === 'student' ? 'Учень (Планета Творчості)' : 'Випускник (Галактика)'}
				{#if selected.mode === 'text'}
					· Текстова анкета
				{/if}
				{#if selected.existingGraduateId}
					· Доповнення до <code>{selected.existingGraduateId}</code>
				{/if}
				{#if createdLabel}
					· {createdLabel}
				{/if}
			</p>
		</div>
		<div class="subs-detail__actions">
			<button type="button" class="btn btn-outline btn-sm" onclick={() => onCopy(formatSubmissionAsProfileJson(selected), 'JSON профілю скопійовано!')}>
				<Copy size={15} aria-hidden="true" /><span>Копіювати JSON</span>
			</button>
			<button type="button" class="btn btn-outline btn-sm" onclick={() => onCopy(formatSubmissionAsText(selected), 'Текст анкети скопійовано!')}>
				<Copy size={15} aria-hidden="true" /><span>Копіювати текст</span>
			</button>
		</div>
	</header>

	{#if copiedMsg}
		<div class="subs-toast" role="status">{copiedMsg}</div>
	{/if}

	<dl class="subs-fields">
		<dt>Відділення</dt>
		<dd>{selected.departments.map((d) => SUBMISSION_DEPARTMENT_LABELS[d] ?? d).join(', ')}</dd>

		{#if selected.graduationYear}
			<dt>Рік випуску</dt>
			<dd>{selected.graduationYear}</dd>
		{/if}
		{#if selected.enrollmentYear}
			<dt>Рік вступу</dt>
			<dd>{selected.enrollmentYear}</dd>
		{/if}
		{#if selected.nickname}
			<dt>Nickname</dt>
			<dd>/{selected.nickname}</dd>
		{/if}
		{#each [['Instagram', selected.instagram], ['Facebook', selected.facebook], ['YouTube', selected.youtube]] as const as [label, val] (label)}
			{#if val}
				<dt>{label}</dt>
				<dd>{@render externalLinkOrText(val, 12)}</dd>
			{/if}
		{/each}
		{#if selected.contact}
			<dt>Телефон / Telegram</dt>
			<dd>
				<SubmissionContactChips
					contact={selected.contact}
					name={selected.name}
					graduateId={selected.existingGraduateId}
					{onCopy}
				/>
			</dd>
		{/if}
		{#if selected.extraSocials?.length}
			<dt>Інші соцмережі</dt>
			<dd>
				<ul>
					{#each selected.extraSocials as s, i (`${s.network}:${s.url}:${i}`)}
						<li><strong>{s.network}:</strong> {@render externalLinkOrText(s.url, 12)}</li>
					{/each}
				</ul>
			</dd>
		{/if}
		{#if selected.existingAvatarActions?.length}
			<dt>Існуючі аватарки</dt>
			<dd>
				<ul>
					{#each selected.existingAvatarActions as av, i (`${av.url}:${i}`)}
						<li>
							<strong>{av.label ?? av.url}:</strong>
							{av.action === 'keep' ? 'залишаємо' : av.action === 'replace' ? 'змінюємо' : 'прибираємо'}
							{#if av.replacementUrl}
								→ {@render externalLinkOrText(av.replacementUrl, 12)}
							{/if}
						</li>
					{/each}
				</ul>
			</dd>
		{/if}
		{#if selected.photoUrl || selected.avatarViaMessenger}
			<dt>Аватарка</dt>
			<dd>
				{#if selected.photoUrl}
					{@render externalLinkOrText(selected.photoUrl, 13)}
				{/if}
				{#if selected.avatarViaMessenger}
					<span>{selected.photoUrl ? ' · ' : ''}Надішле особисто в месенджер</span>
				{/if}
			</dd>
		{/if}
		{#each [['Додаткові аватарки', selected.extraAvatars], ['Галерея', selected.galleryPhotos]] as const as [label, items] (label)}
			{#if items?.length}
				<dt>{label} ({items.length})</dt>
				<dd>
					<ul>
						{#each items as url, i (`${url}:${i}`)}
							<li>
								{@render externalLinkOrText(url, 12)}
							</li>
						{/each}
					</ul>
				</dd>
			{/if}
		{/each}
		{#if selected.extraPhotoUrl}
			<dt>Додаткове фото</dt>
			<dd>{selected.extraPhotoUrl}</dd>
		{/if}
		{#if selected.groups?.length}
			<dt>Групи</dt>
			<dd>{selected.groups.join(', ')}</dd>
		{/if}
		{#if selected.masters?.length}
			<dt>Майстер курсу</dt>
			<dd>
				{#each selected.masters as m, i (`${m.id ?? m.name}:${i}`)}
					{i > 0 ? ', ' : ''}{m.name}{#if m.id}<code class="subs-id">{m.id}</code>{/if}
				{/each}
			</dd>
		{/if}
		{#if selected.teachers?.length}
			<dt>Викладачі</dt>
			<dd>
				<ul>
					{#each selected.teachers as t, i (`${t.name}:${t.subject ?? ''}:${i}`)}
						<li>{t.name}{t.subject ? ` — ${t.subject}` : ''}{#if t.id}<code class="subs-id">{t.id}</code>{/if}</li>
					{/each}
				</ul>
			</dd>
		{/if}
		{#if selected.plays?.length || selected.playsRaw}
			<dt>Вистави та ролі</dt>
			<dd>
				{#if selected.plays?.length}
					<ul>
						{#each selected.plays as p, i (`${p.title}:${p.year ?? ''}:${i}`)}
							<li>{p.year ? `${p.year} — ` : ''}{p.title}{p.role ? ` (${p.role})` : ''}{#if p.playId}<code class="subs-id">{p.playId}</code>{/if}</li>
						{/each}
					</ul>
				{/if}
				{#if selected.playsRaw}
					<pre class="subs-pre">{selected.playsRaw}</pre>
				{/if}
			</dd>
		{/if}
		{#each [['Про себе', selected.bio], ['Додатково', selected.extra], ['Примітка для модератора', selected.applicantNote], ['Текстова анкета', selected.rawText]] as const as [lbl, txt] (lbl)}
			{#if txt}
				<dt>{lbl}</dt>
				<dd><pre class="subs-pre">{txt}</pre></dd>
			{/if}
		{/each}
	</dl>

	<div class="subs-moderation">
		<label class="subs-note-label">
			Нотатка модератора
			<textarea value={noteDraft} maxlength="1000" oninput={(e) => onNoteChange(e.currentTarget.value)} rows="2" placeholder="Коментар щодо обробки..."></textarea>
		</label>
		<div class="subs-moderation__btns">
			<button type="button" class="btn btn-primary btn-sm" disabled={busyId === selected.id} onclick={() => onSetStatus(selected, 'approved')}>
				<CheckCircle2 size={16} aria-hidden="true" /><span>Позначити обробленою</span>
			</button>
			<button type="button" class="btn btn-outline btn-sm" disabled={busyId === selected.id} onclick={() => onSetStatus(selected, 'rejected')}>
				<XCircle size={16} aria-hidden="true" /><span>Відхилити</span>
			</button>
			<button type="button" class="btn btn-outline btn-sm btn-danger" disabled={busyId === selected.id} onclick={() => onRemove(selected)}>
				<Trash2 size={16} aria-hidden="true" /><span>Видалити</span>
			</button>
		</div>
	</div>
</article>

<style>
	.subs-detail {
		container-type: inline-size;
		background: var(--bg-card);
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 1.25rem;
		padding: 1.5rem;
	}
	.subs-detail__header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
		flex-wrap: wrap;
		margin-bottom: 1.25rem;
		padding-bottom: 1rem;
		border-bottom: var(--hairline-width) solid var(--border-main);
	}
	.subs-detail__header h2 { margin: 0 0 0.25rem; }
	.subs-detail__sub { margin: 0; opacity: 0.75; font-size: 0.9rem; }
	.subs-detail__actions,
	.subs-moderation__btns { display: flex; gap: 0.5rem; flex-wrap: wrap; }
	.subs-fields {
		display: grid;
		grid-template-columns: 170px 1fr;
		gap: 0.65rem 1rem;
		margin: 0 0 1.5rem;
	}
	@container (max-width: 520px) {
		.subs-fields { grid-template-columns: 1fr; }
	}
	.subs-fields dt { font-weight: 600; opacity: 0.8; }
	.subs-fields dd { margin: 0; word-break: break-word; }
	.subs-fields ul { margin: 0; padding-left: 1.2rem; }
	.subs-pre { margin: 0; white-space: pre-wrap; font-family: inherit; }
	.subs-id { font-size: 0.78em; opacity: 0.7; margin-left: 0.35rem; }
	.subs-moderation {
		border-top: var(--hairline-width) solid var(--border-main);
		padding-top: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.subs-note-label {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		font-weight: 600;
		font-size: 0.9rem;
	}
	.subs-note-label textarea {
		width: 100%; padding: 0.6rem 0.75rem; border-radius: 0.75rem;
		border: var(--hairline-width) solid var(--border-main); background: var(--bg-page);
		color: var(--text-main); font: inherit;
	}
	.subs-note-label textarea:focus { outline: none; border-color: var(--accent-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 20%, transparent); }
	.btn-danger { color: #ef4444; }
	.badge {
		display: inline-block;
		font-size: 0.75rem;
		padding: 0.12rem 0.5rem;
		border-radius: 9999px;
		font-weight: 600;
	}
	.badge--new { background: color-mix(in srgb, var(--accent-primary) 20%, transparent); }
	.badge--approved { background: rgb(34 197 94 / 0.18); }
	.badge--rejected { background: rgb(239 68 68 / 0.18); }
	.subs-toast {
		margin-bottom: 1rem;
		padding: 0.55rem 0.9rem;
		border-radius: 0.75rem;
		background: rgb(34 197 94 / 0.15);
		font-weight: 600;
	}
</style>
