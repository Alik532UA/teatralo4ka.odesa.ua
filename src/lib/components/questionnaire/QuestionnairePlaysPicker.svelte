<script lang="ts">
	import { Plus, Theater, Trash2 } from 'lucide-svelte';
	import type {
		SubmissionMasterEntry,
		SubmissionPlayEntry,
		SubmissionVariant
	} from '$lib/schemas/submissions';
	import { suggestPlays } from '$lib/utils/questionnaireHelpers';
	import { attachAdaptiveChipLimit } from '$lib/utils/adaptiveChipLimit';

	interface Props {
		variant: SubmissionVariant;
		activeYear: number | null;
		groups: string[];
		masters: SubmissionMasterEntry[];
		plays: SubmissionPlayEntry[];
		playsRaw: string;
		onPlaysChange: (p: SubmissionPlayEntry[]) => void;
		onPendingChange?: (msg: string | null) => void;
	}

	let {
		variant,
		activeYear,
		groups,
		masters,
		plays,
		playsRaw = $bindable(),
		onPlaysChange,
		onPendingChange
	}: Props = $props();

	let playQuery = $state('');
	let playRoleDraft = $state('');
	let playYearDraft = $state<number | null>(null);
	const currentYear = new Date().getFullYear();

	const pendingWarning = $derived.by(() => {
		if (playQuery.trim() || playRoleDraft.trim()) {
			return 'У полі вистави залишився недоданий текст — натисніть «Додати» (або Enter) чи очистіть поля вводу.';
		}
		return null;
	});

	$effect(() => {
		onPendingChange?.(pendingWarning);
		return () => onPendingChange?.(null);
	});

	const isPlaySelected = (playId: string, title: string) =>
		plays.some((p) => (playId && p.playId === playId) || p.title === title);

	const playSuggestions = $derived(
		suggestPlays({
			query: playQuery,
			filterYear: playYearDraft,
			activeYear,
			variant,
			selectedGroups: groups,
			selectedMasters: masters
		}).filter((p) => !isPlaySelected(p.id, p.title))
	);

	const yearPlaceholder = $derived(
		variant === 'graduate' && activeYear ? String(activeYear) : String(currentYear)
	);
	const rawPlaceholder = $derived(
		playSuggestions[0]
			? `${playSuggestions[0].year} — ${playSuggestions[0].title}, роль`
			: '2014 — «Що їм Гекуба?», Гамлет'
	);

	function addPlay(title: string, year: number | null, playId?: string) {
		const clean = title.trim();
		if (!clean || (playId && isPlaySelected(playId, clean))) return;
		onPlaysChange([
			...plays,
			{
				title: clean,
				year,
				...(playId ? { playId } : {}),
				...(playRoleDraft.trim() ? { role: playRoleDraft.trim() } : {})
			}
		]);
		playQuery = '';
		playRoleDraft = '';
		if (!playId) playYearDraft = null;
	}

	function updatePlayRole(index: number, role: string) {
		onPlaysChange(
			plays.map((p, idx) => {
				if (idx !== index) return p;
				const { role: _removed, ...rest } = p;
				return role.trim() ? { ...rest, role } : rest;
			})
		);
	}
</script>

<section class="gq__card gq__two-col gq__two-col--even gq__two-col--fill" data-testid="gq-step-5-section">
	<div class="gq__subblock">
		<div class="gq__subblock-head">
			<label for="gq-play-input"><Theater size={15} aria-hidden="true" /><span><span class="gq__phrase">Додати виставу</span> <span class="gq__phrase">з бази або вручну</span></span></label>
		</div>

		<div class="gq__play-builder">
			<input
				id="gq-play-input"
				type="search"
				bind:value={playQuery}
				placeholder="Пошук або назва вистави..."
				class="gq__input gq__play-title-input"
				onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addPlay(playQuery, playYearDraft))}
			/>
			<input type="number" min="1992" max={currentYear} bind:value={playYearDraft} placeholder={yearPlaceholder} aria-label="Рік вистави" class="gq__input gq__input--yr" data-testid="gq-play-year-input" />
			<input type="text" bind:value={playRoleDraft} placeholder="Роль (опц.)" class="gq__input gq__play-role-input" />
			<button type="button" class="gq__btn gq__btn--outline" disabled={!playQuery.trim()} onclick={() => addPlay(playQuery, playYearDraft)} data-testid="gq-play-add-btn">
				<Plus size={16} aria-hidden="true" />
				<span>Додати</span>
			</button>
		</div>
		{#if playQuery.trim()}<small class="gq__hint">Натисніть «Додати» або Enter, щоб додати виставу до анкети</small>{/if}

		{#if playSuggestions.length > 0}
			<div
				class="gq__chips gq__chips--compact"
				{@attach (node) => attachAdaptiveChipLimit(node, Boolean(playQuery.trim() || playYearDraft !== null))}
			>
				{#each playSuggestions as p (p.id)}
					<button type="button" class="gq__chip" onclick={() => addPlay(p.title, p.year, p.id)} data-testid="gq-play-chip-{p.id}-btn">
						<Plus size={13} aria-hidden="true" />
						<span>{p.year} {p.title}</span>
					</button>
				{/each}
			</div>
		{/if}

		<div class="gq__field">
			<label for="gq-plays-raw"><span class="gq__phrase">Список вистав текстом</span> <span class="gq__phrase">(якщо простіше)</span></label>
			<textarea
				id="gq-plays-raw"
				bind:value={playsRaw}
				rows="2"
				placeholder={rawPlaceholder}
				class="gq__input"
			></textarea>
		</div>
	</div>

	<div class="gq__subblock">
		<div class="gq__subblock-head">
			<span class="gq__label"><Theater size={15} aria-hidden="true" /><span>Обрані вистави та ролі</span></span>
			{#if plays.length > 0}<span class="gq__badge-count">{plays.length}</span>{/if}
		</div>

		{#if plays.length > 0}
			<ul class="gq__items">
				{#each plays as pl, i (pl.title + (pl.year ?? '') + i)}
					<li class="gq__editable-item">
						<span class="gq__item-title">{pl.year ? `${pl.year} — ` : ''}{pl.title}</span>
						<button type="button" class="gq__del" aria-label="Видалити виставу" onclick={() => onPlaysChange(plays.filter((_, idx) => idx !== i))} data-testid="gq-play-remove-{i}-btn">
							<Trash2 size={14} aria-hidden="true" />
						</button>
						<input
							type="text"
							value={pl.role ?? ''}
							oninput={(e) => updatePlayRole(i, e.currentTarget.value)}
							placeholder="Ваша роль..."
							aria-label="Роль у виставі {pl.title}"
							class="gq__input gq__inline-input"
						/>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="gq__muted">Натисніть на виставу з бази ліворуч або додайте свою — вона зʼявиться тут, де одразу можна вписати роль.</p>
		{/if}
	</div>
</section>
