<script lang="ts">
	import { t } from 'svelte-i18n';
	import { CheckCircle2, Save, Trash2, XCircle } from '@lucide/svelte';
	import type { GraduateSubmission, SubmissionStatus } from '#lib/schemas/submissions';

	interface Props {
		selected: GraduateSubmission;
		noteDraft: string;
		noteUnsaved: boolean;
		busy: boolean;
		onNoteChange: (val: string) => void;
		onSaveNote: (item: GraduateSubmission) => void;
		onSetStatus: (item: GraduateSubmission, status: SubmissionStatus) => void;
		onRemove: (item: GraduateSubmission) => void;
	}

	let { selected, noteDraft, noteUnsaved, busy, onNoteChange, onSaveNote, onSetStatus, onRemove }: Props = $props();
</script>

<div class="subs-moderation">
	<label class="subs-note-label">
		{$t('admin.submissions.modNoteLabel')}
		<textarea value={noteDraft} maxlength="1000" oninput={(e) => onNoteChange(e.currentTarget.value)} rows="2" placeholder={$t('admin.submissions.modNotePlaceholder')}></textarea>
	</label>
	<div class="subs-moderation__btns">
		<button type="button" class="btn btn-outline btn-sm" disabled={!noteUnsaved || busy} onclick={() => onSaveNote(selected)} data-testid="admin-subs-note-save-btn">
			<Save size={16} aria-hidden="true" /><span>{$t('admin.submissions.btnSaveNote')}</span>
		</button>
		<button type="button" class="btn btn-primary btn-sm" disabled={busy} onclick={() => onSetStatus(selected, 'approved')}>
			<CheckCircle2 size={16} aria-hidden="true" /><span>{$t('admin.submissions.btnApprove')}</span>
		</button>
		<button type="button" class="btn btn-outline btn-sm" disabled={busy} onclick={() => onSetStatus(selected, 'rejected')}>
			<XCircle size={16} aria-hidden="true" /><span>{$t('admin.submissions.btnReject')}</span>
		</button>
		<button type="button" class="btn btn-outline btn-sm btn-danger" disabled={busy} onclick={() => onRemove(selected)}>
			<Trash2 size={16} aria-hidden="true" /><span>{$t('admin.submissions.btnDelete')}</span>
		</button>
	</div>
</div>

<style>
	.subs-moderation {
		border-top: var(--hairline-width) solid var(--border-main);
		padding-top: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.subs-moderation__btns { display: flex; gap: 0.5rem; flex-wrap: wrap; }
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
	.btn-danger { color: #ef4444; margin-left: auto; }
</style>
