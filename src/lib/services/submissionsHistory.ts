import { asset } from '$app/paths';
import type { GraduateSubmission, SubmissionStatus } from '#lib/schemas/submissions';
import { formatSubmissionIsoDate } from './submissionFormatters';

export type PeriodPreset = '30d' | 'thisMonth' | 'prevMonth' | '7d' | 'all' | 'custom';

export const HISTORY_PERIOD_PRESETS: readonly { id: PeriodPreset; label: string }[] = [
	{ id: '30d', label: 'За 30 днів' },
	{ id: 'thisMonth', label: 'Цей місяць' },
	{ id: 'prevMonth', label: 'Минулий місяць' },
	{ id: '7d', label: 'За 7 днів' },
	{ id: 'all', label: 'За весь час' },
	{ id: 'custom', label: 'Період…' }
];

export interface HistoryItem {
	key: string;
	graduateId?: string;
	slug?: string;
	name: string;
	variant: 'graduate' | 'student';
	graduationYear: number | null;
	submittedAt: string;
	source: 'forms' | 'site';
	status?: SubmissionStatus;
	hasProfile: boolean;
	photoUrl?: string;
	masterIds?: string[];
	/** Анкета з бази, якщо рядок можна відкрити в черзі. */
	submissionId?: string;
}

interface StaticHistoryRow {
	graduateId: string;
	slug: string;
	name: string;
	variant: 'graduate' | 'student';
	graduationYear: number | null;
	submittedAt: string;
	source: 'forms' | 'site';
	hasProfile: boolean;
}

const normName = (s: string) =>
	s.toLowerCase().replace(/['’ʼ`]/g, "'").replace(/\s+/g, ' ').trim();

const FIVE_MIN_MS = 5 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export async function fetchStaticSubmissionsHistory(): Promise<HistoryItem[]> {
	const res = await fetch(asset('galaxy/submissions-history.json'));
	if (!res.ok) throw new Error(`Не вдалося завантажити історію (${res.status})`);
	const rows = (await res.json()) as StaticHistoryRow[];
	return rows.map((r) => ({
		key: `static:${r.graduateId}:${r.submittedAt}`,
		graduateId: r.graduateId,
		slug: r.slug,
		name: r.name,
		variant: r.variant,
		graduationYear: r.graduationYear,
		submittedAt: r.submittedAt,
		source: r.source,
		hasProfile: r.hasProfile
	}));
}

/** Об'єднує статичний архів із заявками Firestore без дублів і відхиленого спаму. */
export function mergeSubmissionsHistory(
	staticItems: readonly HistoryItem[],
	liveSubmissions: readonly GraduateSubmission[],
	includeRejected = false
): HistoryItem[] {
	const merged: HistoryItem[] = staticItems.map((st) => ({ ...st }));

	for (const sub of liveSubmissions) {
		if (!includeRejected && sub.status === 'rejected') continue;
		const iso = formatSubmissionIsoDate(sub.createdAt);
		if (!iso) continue;

		const liveMs = new Date(iso).getTime();
		const subName = normName(sub.name);
		const targetSlug = (sub.existingGraduateId || sub.nickname || '').trim().toLowerCase();

		const duplicate = merged.find((st) => {
			const samePerson =
				(targetSlug && (st.graduateId === targetSlug || st.slug === targetSlug)) ||
				normName(st.name) === subName;
			if (!samePerson) return false;
			const stMs = new Date(st.submittedAt).getTime();
			const tol = sub.status === 'approved' ? ONE_DAY_MS : FIVE_MIN_MS;
			return Math.abs(liveMs - stMs) <= tol;
		});

		if (duplicate) {
			duplicate.submissionId ??= sub.id;
			if (!duplicate.status) duplicate.status = sub.status;
			if (!duplicate.photoUrl && sub.photoUrl) duplicate.photoUrl = sub.photoUrl;
			if (!duplicate.masterIds?.length && sub.masters?.length) {
				const ids = sub.masters.map((m) => m.id).filter((id): id is string => Boolean(id));
				if (ids.length) duplicate.masterIds = ids;
			}
			continue;
		}

		const masterIds = sub.masters?.map((m) => m.id).filter((id): id is string => Boolean(id));

		merged.push({
			key: `live:${sub.id ?? iso}:${sub.name}`,
			submissionId: sub.id,
			graduateId: sub.existingGraduateId || undefined,
			slug: sub.existingGraduateId || undefined,
			name: sub.name,
			variant: sub.variant,
			graduationYear: sub.graduationYear ?? null,
			submittedAt: iso,
			source: 'site',
			status: sub.status,
			hasProfile: Boolean(sub.existingGraduateId),
			photoUrl: sub.photoUrl || undefined,
			masterIds: masterIds?.length ? masterIds : undefined
		});
	}

	return merged;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
export const toLocalDateInput = (d: Date) =>
	`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export function defaultCustomRange(days = 30): { from: string; to: string } {
	const to = new Date();
	const from = new Date(to);
	from.setDate(to.getDate() - days);
	return { from: toLocalDateInput(from), to: toLocalDateInput(to) };
}

export function resolvePeriodRange(
	preset: PeriodPreset,
	customFrom: string,
	customTo: string,
	now = new Date()
): { from: string | null; to: string | null; label: string } {
	const fmt = (d: Date) =>
		`${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
	if (preset === 'all') return { from: null, to: null, label: 'За весь час' };
	if (preset === '7d' || preset === '30d') {
		const days = preset === '7d' ? 7 : 30;
		const start = new Date(now);
		start.setDate(now.getDate() - days);
		return {
			from: `${toLocalDateInput(start)}T00:00:00`,
			to: `${toLocalDateInput(now)}T23:59:59`,
			label: `${fmt(start)} – ${fmt(now)}`
		};
	}
	if (preset === 'thisMonth') {
		const start = new Date(now.getFullYear(), now.getMonth(), 1);
		return {
			from: `${toLocalDateInput(start)}T00:00:00`,
			to: `${toLocalDateInput(now)}T23:59:59`,
			label: `${fmt(start)} – ${fmt(now)}`
		};
	}
	if (preset === 'prevMonth') {
		const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
		const end = new Date(now.getFullYear(), now.getMonth(), 0);
		return {
			from: `${toLocalDateInput(start)}T00:00:00`,
			to: `${toLocalDateInput(end)}T23:59:59`,
			label: `${fmt(start)} – ${fmt(end)}`
		};
	}
	const f = customFrom ? `${customFrom}T00:00:00` : null;
	const t = customTo ? `${customTo}T23:59:59` : null;
	const lFrom = customFrom ? customFrom.split('-').reverse().join('.') : 'початок';
	const lTo = customTo ? customTo.split('-').reverse().join('.') : 'сьогодні';
	return { from: f, to: t, label: `${lFrom} – ${lTo}` };
}

export function filterAndSortHistory(
	items: readonly HistoryItem[],
	options: {
		from: string | null;
		to: string | null;
		variant: 'all' | 'graduate' | 'student';
		order: 'desc' | 'asc';
		uniquePeople: boolean;
	}
): HistoryItem[] {
	const filtered = items.filter((item) => {
		if (options.variant !== 'all' && item.variant !== options.variant) return false;
		if (options.from && item.submittedAt < options.from) return false;
		if (options.to && item.submittedAt > options.to) return false;
		return true;
	});

	const newestFirst = [...filtered].sort(
		(a, b) => b.submittedAt.localeCompare(a.submittedAt) || a.name.localeCompare(b.name, 'uk')
	);

	let result = newestFirst;
	if (options.uniquePeople) {
		const seen = new Set<string>();
		result = newestFirst.filter((item) => {
			const k = item.graduateId || normName(item.name);
			if (seen.has(k)) return false;
			seen.add(k);
			return true;
		});
	}

	return options.order === 'asc' ? [...result].reverse() : result;
}

export function formatDisplayDateTime(iso: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
	return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}` : iso;
}

export function formatHistoryReportText(items: readonly HistoryItem[], periodLabel: string): string {
	const grads = items.filter((i) => i.variant === 'graduate').length;
	const students = items.filter((i) => i.variant === 'student').length;
	const lines = [
		`Заповнені анкети (${periodLabel}) — усього: ${items.length}`,
		`Випускники: ${grads} · Учні (Планета Творчості): ${students}`,
		''
	];
	items.forEach((item, idx) => {
		const dt = formatDisplayDateTime(item.submittedAt);
		const tag = item.variant === 'student' ? 'Планета' : `випуск ${item.graduationYear ?? '—'}`;
		lines.push(`${idx + 1}. ${dt} — ${item.name} (${tag})`);
	});
	return lines.join('\n');
}
