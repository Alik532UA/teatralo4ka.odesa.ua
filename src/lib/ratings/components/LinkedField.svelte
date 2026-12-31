<script lang="ts">
	import {
		CONVERSION_TABLES_V1,
		attendancePercentStops,
		computeFieldView,
		fieldFromGrade,
		fieldFromMissed,
		fieldFromPercent,
		type FieldKey,
		type FieldValue,
		type LessonsPerWeek
	} from '../core/index.ts';

	interface Props {
		field: FieldKey;
		label: string;
		value: FieldValue | undefined;
		lessonsPerWeek: LessonsPerWeek;
		disabled?: boolean;
		syncState?: 'saved' | 'pending' | 'rejected';
		onchange: (next: FieldValue | { clear: true }) => void;
		onblur?: () => void;
	}
	let { field, label, value, lessonsPerWeek, disabled = false, syncState = 'saved', onchange, onblur }: Props = $props();

	let magnetOverride = $state<boolean | null>(null);
	const magnet = $derived(magnetOverride ?? field === 'att');
	let draftPercent = $state<number | null>(null);

	const computed = $derived(computeFieldView(field, value, lessonsPerWeek, CONVERSION_TABLES_V1));
	const stops = $derived(field === 'att' ? attendancePercentStops(lessonsPerWeek, CONVERSION_TABLES_V1) : []);
	const draftGrade = $derived(
		draftPercent !== null
			? computeFieldView(field, fieldFromPercent(draftPercent), lessonsPerWeek, CONVERSION_TABLES_V1).grade
			: computed.grade
	);

	const effectivePercent = $derived(
		draftPercent !== null
			? draftPercent
			: computed.percent !== undefined
				? computed.percent
				: computed.percentRange
					? computed.percentRange[0]
					: 100
	);

	function snapPercent(raw: number): number {
		const clamped = Math.min(100, Math.max(0, Math.round(raw)));
		if (field !== 'att' || !magnet || stops.length === 0) return clamped;
		let best = stops[0];
		let bestDist = Math.abs(clamped - best);
		for (const s of stops) {
			const d = Math.abs(clamped - s);
			if (d < bestDist) {
				best = s;
				bestDist = d;
			}
		}
		return best;
	}

	function onSliderInput(e: Event) {
		const raw = Number((e.currentTarget as HTMLInputElement).value);
		draftPercent = snapPercent(raw);
	}

	function onSliderCommit() {
		if (draftPercent !== null) {
			onchange(fieldFromPercent(draftPercent));
			draftPercent = null;
		}
		onblur?.();
	}

	function stepMissed(delta: number) {
		const base = computed.missed ?? 0;
		onchange(fieldFromMissed(Math.max(0, base + delta)));
	}

	function stepBeh(delta: number) {
		const base = computed.grade ?? 0;
		onchange(fieldFromGrade(Math.min(12, Math.max(0, base + delta))));
	}

	const rangeLabel = $derived.by(() => {
		if (computed.grade === null) return 'не задано';
		if (computed.percentRange) return `оцінка ${computed.grade} (${computed.percentRange[0]}–${computed.percentRange[1]} %)`;
		if (computed.percent !== undefined) return `оцінка ${computed.grade} (${computed.percent} %)`;
		return `оцінка ${computed.grade}`;
	});
</script>

<div class="rt-stack" style="gap:0.45rem;padding:0.5rem 0;border-bottom:1px solid rgba(128,128,128,0.2);" data-testid="ratings-field-{field}-section">
	<div class="rt-between">
		<strong>{label}</strong>
		<span class="rt-row" style="gap:0.35rem;font-size:0.85rem;">
			<span data-testid="ratings-field-{field}-value">{rangeLabel}</span>
			{#if syncState === 'saved'}
				<span title="Збережено">✓</span>
			{:else if syncState === 'pending'}
				<span title="Очікує відправки">☁</span>
			{:else}
				<span title="Помилка збереження">⚠</span>
			{/if}
		</span>
	</div>

	{#if field === 'beh'}
		<div class="rt-row">
			<button type="button" class="rt-btn" {disabled} aria-label="Зменшити поведінку" data-testid="ratings-beh-minus-btn" onclick={() => stepBeh(-1)}>−</button>
			<div class="rt-chips" style="flex:1;">
				{#each [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as g (g)}
					<button
						type="button"
						class="rt-chip"
						class:rt-chip--active={computed.grade === g}
						{disabled}
						data-testid="ratings-beh-chip-{g}-btn"
						onclick={() => onchange(fieldFromGrade(g))}
					>{g}</button>
				{/each}
			</div>
			<button type="button" class="rt-btn" {disabled} aria-label="Збільшити поведінку" data-testid="ratings-beh-plus-btn" onclick={() => stepBeh(1)}>+</button>
		</div>
		{#if computed.grade !== null}
			<div>
				<button type="button" class="rt-btn rt-btn--ghost" {disabled} data-testid="ratings-beh-clear-btn" onclick={() => onchange({ clear: true })}>
					Очистити
				</button>
			</div>
		{/if}
	{:else}
		{#if field === 'att'}
			<div class="rt-between">
				<span class="rt-muted">
					Пропущено
					{#if computed.missedApprox}≈{/if}
					{#if computed.missedRange}
						({computed.missedRange[0]}–{computed.missedRange[1]})
					{/if}
				</span>
				<div class="rt-row">
					<button type="button" class="rt-btn" {disabled} aria-label="Менше пропусків" data-testid="ratings-att-missed-minus-btn" onclick={() => stepMissed(-1)}>−</button>
					<input
						type="number"
						class="rt-input"
						style="width:76px;text-align:center;"
						min="0"
						max="50"
						{disabled}
						value={computed.missed ?? ''}
						aria-label="Кількість пропущених уроків"
						data-testid="ratings-att-missed-input"
						oninput={(e) => {
							const v = (e.currentTarget as HTMLInputElement).value;
							const n = Number(v);
							if (v !== '' && Number.isFinite(n)) onchange(fieldFromMissed(n));
						}}
						{onblur}
					/>
					<button type="button" class="rt-btn" {disabled} aria-label="Більше пропусків" data-testid="ratings-att-missed-plus-btn" onclick={() => stepMissed(1)}>+</button>
				</div>
			</div>
			<label class="rt-row rt-muted" style="font-size:0.82rem;" data-testid="ratings-att-magnet-label">
				<input type="checkbox" checked={magnet} onchange={(e) => (magnetOverride = (e.currentTarget as HTMLInputElement).checked)} {disabled} data-testid="ratings-att-magnet-checkbox" />
				Притягувати повзунок до табличних значень ({lessonsPerWeek} ур./тиж.)
			</label>
		{/if}

		<div class="rt-row" style="flex-wrap:nowrap;">
			<input
				type="range"
				class="rt-slider"
				min="0"
				max="100"
				step="1"
				{disabled}
				value={effectivePercent}
				aria-label="{label} у відсотках"
				aria-valuetext="{effectivePercent} відсотків, оцінка {draftGrade ?? 'не задано'}"
				data-testid="ratings-{field}-percent-slider"
				oninput={onSliderInput}
				onchange={onSliderCommit}
				onpointerup={onSliderCommit}
				ontouchend={onSliderCommit}
			/>
			<input
				type="number"
				class="rt-input"
				style="width:76px;text-align:center;"
				min="0"
				max="100"
				{disabled}
				value={draftPercent ?? computed.percent ?? ''}
				aria-label="{label} відсоток"
				data-testid="ratings-{field}-percent-input"
				oninput={(e) => {
					const raw = (e.currentTarget as HTMLInputElement).value;
					const n = Number(raw);
					if (raw !== '' && Number.isFinite(n)) onchange(fieldFromPercent(n));
				}}
				{onblur}
			/>
		</div>

		<div class="rt-chips">
			{#each [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as g (g)}
				<button
					type="button"
					class="rt-chip"
					class:rt-chip--active={computed.grade === g}
					{disabled}
					data-testid="ratings-{field}-chip-{g}-btn"
					onclick={() => onchange(fieldFromGrade(g))}
				>{g}</button>
			{/each}
			{#if field === 'ctl' && computed.grade !== null}
				<button type="button" class="rt-btn rt-btn--ghost" {disabled} data-testid="ratings-ctl-clear-btn" onclick={() => onchange({ clear: true })}>
					Очистити
				</button>
			{/if}
		</div>
	{/if}
</div>
