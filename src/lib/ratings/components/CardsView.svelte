<script lang="ts">
	import type { Semester } from '../core/index.ts';
	import { ratingsApi } from '../firebase/api.ts';
	import type { GroupRecord, TeacherDataStore } from '../state/data.svelte.ts';
	import type { SyncController } from '../state/sync.svelte.ts';
	import { buildCardRows, cardPdfFileName, cardZipFileName, type CardCellLike } from '../cards/layout.ts';

	interface Props {
		group: GroupRecord;
		tid: string;
		semester: Semester | 'year';
		store: TeacherDataStore;
		sync: SyncController;
		onBack: () => void;
	}
	let { group, tid, semester, store, sync, onBack }: Props = $props();

	let busy = $state(false);
	let statusMsg = $state<string | null>(null);
	let errorMsg = $state<string | null>(null);

	const DEPT_LABELS: Record<string, string> = {
		E: 'Відділення естетичного виховання',
		T: 'Театральне відділення',
		MT: 'Відділення музичного театру',
		M: 'Інструментальне відділення',
		ART: 'Художнє відділення'
	};

	const students = $derived(
		store.enrollments
			.filter((e) => e.groupId === group.id && e.status === 'active')
			.map((e) => ({
				e,
				ready:
					semester === 'year'
						? store.studentReadiness(e.studentId, group, 1, tid, sync).ready &&
							store.studentReadiness(e.studentId, group, 2, tid, sync).ready
						: store.studentReadiness(e.studentId, group, semester, tid, sync).ready
			}))
	);

	async function buildPdfFor(studentId: string, displayName: string, rawData: Awaited<ReturnType<typeof ratingsApi.generateCardData>>) {
		const { renderReportCardPdf } = await import('../cards/render.ts');
		const sCells = rawData.cells.filter((c) => c.studentId === studentId);
		const subjectMap = new Map(rawData.subjects.map((s) => [String(s.key), String(s.cardTitle ?? s.title ?? s.key)]));
		const groupSubjOrder = new Map(group.subjects.map((s) => [s.key, s.order]));

		const rows = buildCardRows(
			sCells.map((c) => ({
				subjectKey: String(c.subjectKey),
				title: typeof c.title === 'string' ? c.title : undefined,
				kind: c.kind === 'slot' ? 'slot' : 'subject',
				slot: c.slot === 'indSpeech' || c.slot === 'elective' ? c.slot : undefined,
				slotState: c.slotState as CardCellLike['slotState'],
				order: groupSubjOrder.get(String(c.subjectKey)) ?? 999,
				lessonsPerWeek: (c.lessonsPerWeek === 1 || c.lessonsPerWeek === 3 ? c.lessonsPerWeek : 2) as 1 | 2 | 3,
				s1: c.s1 as CardCellLike['s1'],
				s2: c.s2 as CardCellLike['s2'],
				year:
					c.final && typeof c.final === 'object' && 'year' in c.final
						? (c.final as { year: number | 'NA' | null }).year === 'NA'
							? { state: 'NA' as const }
							: typeof (c.final as { year: number | 'NA' | null }).year === 'number'
								? { state: 'num' as const, value: (c.final as { year: number }).year }
								: null
						: null
			})),
			(k) => subjectMap.get(k) ?? store.subjectTitle(k),
			semester,
			Boolean(rawData.settings.includeNA)
		);

		const master = rawData.teachers.find((t) => group.masterTeacherIds.includes(t.id));
		const depts = (rawData.settings.departments ?? DEPT_LABELS) as Record<string, string>;
		return renderReportCardPdf({
			groupCode: group.code,
			departmentTitle: depts[group.department] ?? DEPT_LABELS[group.department] ?? group.department,
			masterName: master?.displayName ?? '—',
			yearLabel: group.yearId.replace('-', ' / '),
			studentDisplayName: displayName,
			director: String(rawData.settings.director ?? 'Олена ТКАЧ'),
			deputy: String(rawData.settings.deputy ?? 'Оксана ПАНЧЕНКО'),
			semester,
			rows
		});
	}

	async function singleCard(studentId: string, displayName: string, mode: 'preview' | 'download') {
		busy = true;
		errorMsg = null;
		statusMsg = 'Генеруємо табель…';
		try {
			const data = await ratingsApi.generateCardData({ groupId: group.id, studentId, semester });
			const bytes = await buildPdfFor(studentId, displayName, data);
			const { openBlobPreview, triggerBlobDownload } = await import('../cards/zip.ts');
			const name = cardPdfFileName(group.code, displayName, group.department === 'M');
			if (mode === 'preview') openBlobPreview(bytes, name);
			else triggerBlobDownload(bytes, 'application/pdf', name);
			statusMsg = `Готово: ${name}`;
		} catch (e) {
			const msg = e instanceof Error ? e.message : 'Помилка генерації табеля';
			errorMsg = /Tinos|шрифт/i.test(msg)
				? 'Шрифти для PDF-табеля (Tinos) ще не додано на сервер або недоступні. Зверніться до адміністратора.'
				: msg;
			statusMsg = null;
		} finally {
			busy = false;
		}
	}

	async function downloadAllZip() {
		busy = true;
		errorMsg = null;
		statusMsg = 'Готуємо архів ZIP…';
		try {
			const data = await ratingsApi.generateCardData({ groupId: group.id, semester });
			const files: Array<{ name: string; bytes: Uint8Array }> = [];
			const usedNames = new Map<string, number>();
			const skipped: string[] = [];
			for (const s of students) {
				if (!s.ready) {
					skipped.push(s.e.displayName);
					continue;
				}
				const bytes = await buildPdfFor(s.e.studentId, s.e.displayName, data);
				const baseName = cardPdfFileName(group.code, s.e.displayName, group.department === 'M');
				const count = (usedNames.get(baseName) ?? 0) + 1;
				usedNames.set(baseName, count);
				const uniqueName = count === 1 ? baseName : baseName.replace(/\.pdf$/i, ` (${count}).pdf`);
				files.push({ name: uniqueName, bytes });
			}
			if (files.length === 0) {
				statusMsg = null;
				errorMsg = 'Жодного готового учня для архіву.';
				return;
			}
			const { buildCardsZip, triggerBlobDownload } = await import('../cards/zip.ts');
			const zipBytes = buildCardsZip(files);
			triggerBlobDownload(zipBytes, 'application/zip', cardZipFileName(group.code, semester));
			statusMsg = skipped.length > 0
				? `Архів збережено (${files.length} табелів). Пропущено неготових: ${skipped.join(', ')}.`
				: `Архів збережено (${files.length} табелів).`;
		} catch (e) {
			const msg = e instanceof Error ? e.message : 'Помилка створення ZIP';
			errorMsg = /Tinos|шрифт/i.test(msg)
				? 'Шрифти для PDF-табеля (Tinos) ще не додано на сервер або недоступні. Зверніться до адміністратора.'
				: msg;
			statusMsg = null;
		} finally {
			busy = false;
		}
	}
</script>

<section class="rt-stack" data-testid="ratings-cards-section">
	<div class="rt-between">
		<div class="rt-row">
			<button type="button" class="rt-btn rt-btn--ghost" data-testid="ratings-cards-back-btn" onclick={onBack}>← {group.code}</button>
			<h2 class="rt-title" data-testid="ratings-cards-title">Табелі · {group.code}</h2>
		</div>
		<button type="button" class="rt-btn rt-btn--primary" disabled={busy} data-testid="ratings-cards-zip-btn" onclick={downloadAllZip}>
			Завантажити всі табелі (ZIP)
		</button>
	</div>

	{#if statusMsg}<p class="rt-banner" data-testid="ratings-cards-status">{statusMsg}</p>{/if}
	{#if errorMsg}<p class="rt-banner rt-banner--err" role="alert" data-testid="ratings-cards-error">{errorMsg}</p>{/if}

	<div class="rt-stack">
		{#each students as s (s.e.studentId)}
			<div class="rt-card rt-between" style="margin:0;">
				<span class="rt-row">
					<strong>{s.e.no}.</strong> {s.e.displayName}
					{#if s.ready}
						<span class="rt-badge rt-badge--ok">Готовий</span>
					{:else}
						<span class="rt-badge rt-badge--warn">Не заповнено</span>
					{/if}
				</span>
				<div class="rt-row">
					<button
						type="button"
						class="rt-btn"
						disabled={busy || !s.ready}
						data-testid="ratings-card-preview-{s.e.studentId}-btn"
						onclick={() => singleCard(s.e.studentId, s.e.displayName, 'preview')}
					>
						Переглянути
					</button>
					<button
						type="button"
						class="rt-btn"
						disabled={busy || !s.ready}
						data-testid="ratings-card-download-{s.e.studentId}-btn"
						onclick={() => singleCard(s.e.studentId, s.e.displayName, 'download')}
					>
						Завантажити PDF
					</button>
				</div>
			</div>
		{/each}
	</div>
</section>
