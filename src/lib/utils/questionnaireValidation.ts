import type { GraduateSubmission, SubmissionVariant } from '$lib/schemas/submissions';

export interface QuestionnaireFormValidationInput {
	variant: SubmissionVariant;
	name: string;
	departments: GraduateSubmission['departments'];
	graduationYear: number | null;
	enrollmentYear: number | null;
	nickname: string;
	photoUrl: string;
	avatarViaMessenger: boolean;
	existingAvatarActions?: GraduateSubmission['existingAvatarActions'];
	existingHasPhoto?: boolean;
	groups?: string[];
	masters?: GraduateSubmission['masters'];
	teachers?: GraduateSubmission['teachers'];
	plays?: GraduateSubmission['plays'];
	playsRaw?: string;
	bio?: string;
	extra?: string;
}

export type ValidationPayload = Pick<
	GraduateSubmission,
	| 'name'
	| 'departments'
	| 'graduationYear'
	| 'enrollmentYear'
	| 'nickname'
	| 'variant'
	| 'photoUrl'
	| 'avatarViaMessenger'
	| 'existingAvatarActions'
	| 'facebook'
	| 'instagram'
	| 'youtube'
	| 'contact'
	| 'extraSocials'
	| 'extraAvatars'
	| 'galleryPhotos'
> & { existingHasPhoto?: boolean };

export function getEnrollmentYearError(
	variant: SubmissionVariant,
	enrollmentYear: number | null | undefined,
	graduationYear: number | null | undefined
): string | null {
	if (enrollmentYear == null) return null;
	if (!Number.isInteger(enrollmentYear)) {
		return 'Рік вступу має бути цілим числом.';
	}
	const maxYear = new Date().getFullYear();
	if (enrollmentYear > maxYear) {
		return `Рік вступу не може перевищувати ${maxYear}.`;
	}
	if (variant === 'graduate' && graduationYear != null) {
		if (enrollmentYear >= graduationYear) {
			return `Рік вступу має бути меншим за рік випуску (${graduationYear}).`;
		}
		if (graduationYear - enrollmentYear > 15) {
			return `Рік вступу має бути не раніше ніж за 15 років до випуску (з ${graduationYear - 15}).`;
		}
		return null;
	}
	const minYear = maxYear - 15;
	if (enrollmentYear < (variant === 'student' ? minYear : 1981)) {
		return variant === 'student'
			? `Рік вступу має бути не раніше ніж ${minYear}.`
			: 'Рік вступу має бути не раніше 1981 року.';
	}
	return null;
}

export function getNicknameError(nickname: string | undefined): string | null {
	const clean = (nickname ?? '').trim().replace(/^[/ @]+/, '');
	if (!clean) return null;
	if (!/^[a-z0-9_-]{2,80}$/.test(clean)) {
		return 'Nickname має містити лише малі латинські літери, цифри, "-" або "_" (від 2 до 80 символів).';
	}
	return null;
}

export function isPrimaryAvatarRequired(data: ValidationPayload): boolean {
	if (data.photoUrl?.trim() || data.avatarViaMessenger) return false;
	const primary = data.existingAvatarActions?.find((a) => a.isPrimary);
	if (primary) return primary.action === 'replace';
	return !data.existingHasPhoto;
}

export function validateStep(
	step: number,
	data: ValidationPayload
): { message: string; step: 2 | 3 } | null {
	if (step === 2) {
		const trimmedName = data.name.trim();
		if (trimmedName.length < 2) {
			return { message: "Вкажіть ім'я та прізвище (щонайменше 2 символи).", step: 2 };
		}
		if (trimmedName.length > 160) {
			return { message: "Ім'я та прізвище не може перевищувати 160 символів.", step: 2 };
		}
		if (data.departments.length === 0) {
			return { message: 'Оберіть хоча б одне відділення.', step: 2 };
		}
		if (
			data.departments.includes('vocal') &&
			(data.variant === 'student' || (data.graduationYear != null && data.graduationYear > 2006))
		) {
			return { message: 'Вокальне відділення діяло лише до 2006 року випуску.', step: 2 };
		}
		const maxGradYear = new Date().getFullYear() + 1;
		if (
			data.variant === 'graduate' &&
			(data.graduationYear == null ||
				!Number.isInteger(data.graduationYear) ||
				data.graduationYear < 1996 ||
				data.graduationYear > maxGradYear)
		) {
			return { message: `Вкажіть коректний рік випуску (1996–${maxGradYear}).`, step: 2 };
		}
		const nickErr = getNicknameError(data.nickname);
		if (nickErr) return { message: nickErr, step: 2 };
		const enrollErr = getEnrollmentYearError(data.variant, data.enrollmentYear, data.graduationYear);
		if (enrollErr) return { message: enrollErr, step: 2 };
		if ((data.contact?.trim().length ?? 0) > 120) {
			return { message: 'Контакт (телефон або Telegram) не може перевищувати 120 символів.', step: 2 };
		}
		for (const [label, val] of [
			['Instagram', data.instagram],
			['Facebook', data.facebook],
			['YouTube', data.youtube]
		] as const) {
			if ((val?.trim().length ?? 0) > 500) {
				return { message: `Посилання ${label} не може перевищувати 500 символів.`, step: 2 };
			}
		}
		if ((data.extraSocials?.length ?? 0) > 10) {
			return { message: 'Можна додати щонайбільше 10 додаткових соцмереж.', step: 2 };
		}
		const badExtraSocial = data.extraSocials?.find(
			(s) => s.network.trim().length > 60 || s.url.trim().length > 500
		);
		if (badExtraSocial) {
			return { message: 'Назва додаткової соцмережі до 60 символів, посилання — до 500.', step: 2 };
		}
	}
	if (step === 3) {
		if (isPrimaryAvatarRequired(data)) {
			return {
				message: 'Додайте посилання на основну аватарку або позначте, що надішлете її у месенджер.',
				step: 3
			};
		}
		if ((data.photoUrl?.trim().length ?? 0) > 500) {
			return { message: 'Посилання на основну аватарку не може перевищувати 500 символів.', step: 3 };
		}
		const missingExtraReplacement = data.existingAvatarActions?.some(
			(a) => !a.isPrimary && a.action === 'replace' && !a.replacementUrl?.trim() && !data.avatarViaMessenger
		);
		if (missingExtraReplacement) {
			return {
				message: 'Вкажіть посилання для заміни додаткової аватарки або позначте відправку в месенджер.',
				step: 3
			};
		}
		if (data.existingAvatarActions?.some((a) => (a.replacementUrl?.trim().length ?? 0) > 500)) {
			return { message: 'Посилання для заміни аватарки не може перевищувати 500 символів.', step: 3 };
		}
		if ((data.extraAvatars?.length ?? 0) > 8 || data.extraAvatars?.some((u) => u.trim().length > 500)) {
			return { message: 'Додаткові аватарки: щонайбільше 8 посилань по 500 символів кожне.', step: 3 };
		}
		if ((data.galleryPhotos?.length ?? 0) > 64 || data.galleryPhotos?.some((u) => u.trim().length > 500)) {
			return { message: 'Галерея фото: щонайбільше 64 посилання по 500 символів кожне.', step: 3 };
		}
	}
	return null;
}

export function validateStructuredForm(
	data: ValidationPayload,
	fullInput?: Pick<
		QuestionnaireFormValidationInput,
		'groups' | 'masters' | 'teachers' | 'plays' | 'playsRaw' | 'bio' | 'extra'
	>
): { message: string; step: 2 | 3 | 4 | 5 | 6 } | null {
	const baseErr = validateStep(2, data) ?? validateStep(3, data);
	if (baseErr) return baseErr;
	if (!fullInput) return null;

	if ((fullInput.groups?.length ?? 0) > 20 || fullInput.groups?.some((g) => g.trim().length > 160)) {
		return { message: 'Можна додати щонайбільше 20 груп (назва до 160 символів).', step: 4 };
	}
	if ((fullInput.masters?.length ?? 0) > 15 || fullInput.masters?.some((m) => m.name.trim().length > 160)) {
		return { message: 'Можна додати щонайбільше 15 майстрів курсу (до 160 символів).', step: 4 };
	}
	if (
		(fullInput.teachers?.length ?? 0) > 30 ||
		fullInput.teachers?.some((t) => t.name.trim().length > 160 || (t.subject?.trim().length ?? 0) > 160)
	) {
		return { message: 'Можна додати щонайбільше 30 викладачів (імʼя та предмет до 160 символів).', step: 4 };
	}
	if (
		(fullInput.plays?.length ?? 0) > 40 ||
		fullInput.plays?.some((p) => p.title.trim().length > 240 || (p.role?.trim().length ?? 0) > 240)
	) {
		return { message: 'Можна додати щонайбільше 40 вистав (назва та роль до 240 символів).', step: 5 };
	}
	const badPlayYear = fullInput.plays?.find(
		(p) => p.year != null && (!Number.isInteger(p.year) || p.year < 1992 || p.year > 2035)
	);
	if (badPlayYear) {
		return { message: `Рік вистави «${badPlayYear.title}» має бути в межах 1992–2035.`, step: 5 };
	}
	if ((fullInput.playsRaw?.trim().length ?? 0) > 4000) {
		return { message: 'Текстовий список вистав не може перевищувати 4000 символів.', step: 5 };
	}
	if ((fullInput.bio?.trim().length ?? 0) > 4000) {
		return { message: 'Поле «Про себе» не може перевищувати 4000 символів.', step: 6 };
	}
	if ((fullInput.extra?.trim().length ?? 0) > 3000) {
		return { message: 'Поле «Додатково» не може перевищувати 3000 символів.', step: 6 };
	}
	return null;
}
