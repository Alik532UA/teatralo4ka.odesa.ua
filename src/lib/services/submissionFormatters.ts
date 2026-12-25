import { withoutMasterDuplicates } from '#lib/utils/teacherSubjects';
import { cleanGroupLabel, getGroupByTitleOrAbbr } from '#lib/data/groups';
import type { GraduateSubmission, SubmissionDepartment } from '#lib/schemas/submissions';

export const SUBMISSION_DEPARTMENT_LABELS: Record<SubmissionDepartment, string> = {
	theatre: 'Театральне',
	art: 'Художнє',
	music: 'Музичне',
	vocal: 'Вокальне'
};

function parseSubmissionDate(raw: unknown): Date | null {
	if (!raw) return null;
	let date: Date | null = null;
	if (raw instanceof Date) {
		date = raw;
	} else if (typeof raw === 'object' && raw !== null && 'toDate' in raw && typeof (raw as { toDate: unknown }).toDate === 'function') {
		date = (raw as { toDate: () => Date }).toDate();
	} else if (typeof raw === 'object' && raw !== null && 'seconds' in raw && typeof (raw as { seconds: unknown }).seconds === 'number') {
		date = new Date((raw as { seconds: number }).seconds * 1000);
	}
	return date && !Number.isNaN(date.getTime()) ? date : null;
}

export function formatSubmissionIsoDate(raw: unknown): string | undefined {
	const d = parseSubmissionDate(raw);
	if (!d) return undefined;
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function formatSubmissionDate(raw: unknown): string {
	const date = parseSubmissionDate(raw);
	if (!date) return '';
	return date.toLocaleString('uk-UA', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}

export function extractNameFromRawText(rawText: string): string {
	const m = /Ім['’ʼ]?я\s*Прізвище\s*:\s*([^\r\n]+)/i.exec(rawText);
	const cand = m?.[1]?.replace(/^[—\-\s]+|[—\-\s]+$/g, '').trim();
	if (cand && cand.length >= 2) return cand.slice(0, 120);
	const firstLine = rawText
		.split(/\r?\n/)
		.map((l) => l.trim())
		.find(
			(l) =>
				l.length >= 2 &&
				!/^(?:[🌌🌍]|Галактика випускників|Планета Творчості)/iu.test(l)
		);
	return (firstLine || 'Текстова анкета').slice(0, 120);
}

/**
 * Форматує заповнену (або частково заповнену) анкету у текст для буфера обміну чи месенджера.
 */
export function formatSubmissionAsText(
	data: Partial<GraduateSubmission>,
	variant: 'graduate' | 'student' = data.variant ?? 'graduate'
): string {
	if (data.mode === 'text' && data.rawText?.trim()) {
		return data.rawText.trim();
	}
	const lines: string[] = [];
	lines.push(
		variant === 'student'
			? 'Планета Творчості — Анкета учня Одеської театральної школи'
			: 'Галактика випускників — Анкета випускника ДТШ/МТШ/ОТШ'
	);
	lines.push('');
	lines.push(`Ім'я Прізвище: ${data.name?.trim() || '—'}`);

	const depts =
		data.departments && data.departments.length > 0
			? data.departments.map((d) => SUBMISSION_DEPARTMENT_LABELS[d] ?? d).join(', ')
			: '—';
	lines.push(`Відділення: ${depts}`);

	if (variant === 'graduate') {
		lines.push(`Рік випуску: ${data.graduationYear ?? '—'}`);
	}
	lines.push(`Рік вступу: ${data.enrollmentYear ?? '—'}`);
	lines.push(`Nickname: ${data.nickname?.trim() || '—'}`);
	lines.push(`Facebook: ${data.facebook?.trim() || '—'}`);
	lines.push(`Instagram: ${data.instagram?.trim() || '—'}`);
	if (data.youtube?.trim()) lines.push(`YouTube: ${data.youtube.trim()}`);
	if (data.extraSocials?.length) {
		for (const s of data.extraSocials) lines.push(`${s.network}: ${s.url}`);
	}
	lines.push(
		`Аватарка: ${data.photoUrl?.trim() || (data.avatarViaMessenger ? 'надішлю особисто в месенджер' : 'надішлю особисто')}`
	);
	if (data.existingAvatarActions?.length) {
		const actText: Record<string, string> = {
			keep: 'залишаємо',
			replace: 'змінюємо',
			remove: 'прибираємо'
		};
		lines.push('Існуючі аватарки на сайті:');
		for (const av of data.existingAvatarActions) {
			const rep = av.replacementUrl?.trim() ? ` -> ${av.replacementUrl.trim()}` : '';
			lines.push(`- ${av.label ?? av.url}: ${actText[av.action] ?? av.action}${rep}`);
		}
	}
	if (data.extraAvatars?.length) {
		lines.push(`Додаткові аватарки (${data.extraAvatars.length}):`);
		for (const url of data.extraAvatars) lines.push(`- ${url}`);
	} else if (data.extraPhotoUrl?.trim()) {
		lines.push(`Додаткове фото: ${data.extraPhotoUrl.trim()}`);
	}
	if (data.galleryPhotos?.length) {
		lines.push(`Галерея (${data.galleryPhotos.length}):`);
		for (const url of data.galleryPhotos) lines.push(`- ${url}`);
	}
	lines.push(`Телефон / Telegram: ${data.contact?.trim() || '—'}`);
	lines.push(
		`Назва групи: ${data.groups && data.groups.length > 0 ? data.groups.join(', ') : '—'}`
	);
	lines.push(
		`Майстер курсу (${variant === 'student' ? 'ОТШ' : 'ДТШ'}): ${
			data.masters && data.masters.length > 0
				? data.masters.map((m) => m.name).join(', ')
				: '—'
		}`
	);

	lines.push('');
	lines.push('Список вистав, ролі:');
	if (data.plays && data.plays.length > 0) {
		for (const p of data.plays) {
			const yr = p.year ? `${p.year} ─ ` : '';
			const role = p.role ? `, ${p.role}` : '';
			lines.push(`- ${yr}${p.title}${role}`);
		}
	}
	if (data.playsRaw?.trim()) {
		lines.push(data.playsRaw.trim());
	}
	if ((!data.plays || data.plays.length === 0) && !data.playsRaw?.trim()) {
		lines.push('—');
	}

	lines.push('');
	lines.push('Викладачі:');
	if (data.teachers && data.teachers.length > 0) {
		for (const t of data.teachers) {
			lines.push(`- ${t.name}${t.subject ? ` — ${t.subject}` : ''}`);
		}
	} else {
		lines.push('—');
	}

	lines.push('');
	lines.push(
		variant === 'student' ? 'Про себе:' : '«Про себе» та «Життя після випуску»:'
	);
	lines.push(data.bio?.trim() || '—');

	if (data.extra?.trim()) {
		lines.push('');
		lines.push('Додатково:');
		lines.push(data.extra.trim());
	}

	if (variant === 'student') {
		lines.push('');
		lines.push(`Згода учня на публікацію: ${data.consentSelf ? 'так' : '—'}`);
		lines.push(`Згода батьків: ${data.consentParents ? 'так' : '—'}`);
	}

	if (data.applicantNote?.trim()) {
		lines.push('');
		lines.push('Примітка для модератора:');
		lines.push(data.applicantNote.trim());
	}

	return lines.join('\n');
}

/**
 * Генерує JSON-заготовку профілю у форматі `static/graduates/profiles/<slug>.json`.
 */
export function formatSubmissionAsProfileJson(data: GraduateSubmission): string {
	const slug = (data.nickname || data.existingGraduateId || 'new-slug')
		.toLowerCase()
		.replace(/[^a-z0-9_-]/g, '') || 'new-slug';
	const id = data.existingGraduateId || slug;

	const socials: Array<{ network: string; url: string }> = [];
	if (data.facebook?.trim()) {
		socials.push({ network: 'facebook', url: data.facebook.trim() });
	}
	if (data.instagram?.trim()) {
		const rawIg = data.instagram.trim();
		const url = rawIg.startsWith('http')
			? rawIg
			: `https://www.instagram.com/${rawIg.replace(/^@/, '')}`;
		socials.push({ network: 'instagram', url });
	}
	if (data.youtube?.trim()) {
		socials.push({ network: 'youtube', url: data.youtube.trim() });
	}
	for (const s of data.extraSocials ?? []) {
		socials.push({ network: s.network.toLowerCase(), url: s.url });
	}

	const plays = (data.plays ?? []).map((p) => ({
		...(p.year ? { year: p.year } : {}),
		text: p.title,
		...(p.playId ? { playId: p.playId } : {}),
		...(p.role ? { role: p.role } : {})
	}));

	const seenUnlinked = new Set<string>();
	const unlinkedGroups = (data.groups ?? []).filter((g) => {
		const cleaned = cleanGroupLabel(g);
		if (!cleaned) return false;
		if (getGroupByTitleOrAbbr(cleaned)) return false;
		const key = cleaned.toLowerCase();
		if (seenUnlinked.has(key)) return false;
		seenUnlinked.add(key);
		return true;
	});

	const submittedAt = formatSubmissionIsoDate(data.createdAt);
	const teachers = withoutMasterDuplicates(data.teachers ?? [], data.masters ?? []);
	const profile = {
		id,
		slug,
		code: slug,
		name: data.name,
		...(data.variant === 'student' ? { kind: 'student' } : {}),
		...(data.graduationYear ? { graduationYear: data.graduationYear } : {}),
		...(data.enrollmentYear ? { enrollmentYears: [data.enrollmentYear] } : {}),
		departments: data.departments,
		plays,
		bio: data.bio ? data.bio.split(/\n+/).map((s) => s.trim()).filter(Boolean) : [],
		socials,
		festivals: [],
		masters: (data.masters ?? []).map((m) => (m.id ? { id: m.id } : { name: m.name })),
		...(teachers.length > 0
			? {
					teachers: teachers.map((t) => {
						const subjects = t.subject
							? t.subject.split(',').map((s) => s.trim()).filter(Boolean)
							: [];
						return {
							...(t.id ? { id: t.id } : { name: t.name }),
							...(subjects.length > 0 ? { subjects } : {})
						};
					})
				}
			: {}),
		...(unlinkedGroups.length > 0 ? { unlinkedGroups } : {}),
		...(submittedAt ? { submittedAt } : {})
	};

	return JSON.stringify(profile, null, '\t');
}
