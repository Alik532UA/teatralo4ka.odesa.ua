import { getGraduationYears } from '$lib/data/graduates';
import type { PersonEntry } from '$lib/data/personLookup';

type Translate = (key: string, options?: { values?: Record<string, string | number> }) => string;

/** Повертає стислий підпис ролі/статусу людини для адмінського пікера й карток. */
export function personRoleBadge(person: PersonEntry, t: Translate): string {
	const parts: string[] = [];

	if (person.graduate) {
		const kind = person.graduateKind;
		const year = person.graduationYear;
		const years = getGraduationYears({
			graduationYear: year,
			graduationYears: person.graduate.graduationYears
		});
		const yearsLabel = years.length > 0 ? years.join(', ') : null;
		if (kind === 'student') {
			parts.push(t('admin.contacts.badgeStudent'));
		} else if (kind === 'attended') {
			parts.push(
				yearsLabel
					? t('admin.contacts.badgeStudiedUntil', { values: { year: yearsLabel } })
					: t('admin.contacts.badgeAttended')
			);
		} else if (kind === 'intensiveCourse') {
			parts.push(t('galaxy.departments.intensive'));
		} else if (kind === 'festivalGuest') {
			parts.push(t('admin.contacts.badgeFestivalGuest'));
		} else if (kind === 'friend') {
			parts.push(t('admin.contacts.badgeFriend'));
		} else {
			parts.push(
				yearsLabel
					? t('admin.contacts.graduationYear', { values: { year: yearsLabel } })
					: t('admin.contacts.badgeGraduate')
			);
		}

		if (person.master) {
			parts.push(masterStatusLabel(person.masterStatus, t));
		}
		return parts.join(' · ');
	}

	if (person.entityType === 'master') {
		parts.push(masterStatusLabel(person.masterStatus, t));
		return parts.join(' · ');
	}

	if (person.entityType === 'expert') {
		parts.push(t('admin.contacts.badgeExpert'));
		if (person.friendSlug) parts.push(t('admin.contacts.badgeFriend'));
		if (person.city) parts.push(person.city);
		return parts.join(' · ');
	}

	return t('admin.contacts.badgeFriend');
}

function masterStatusLabel(status: PersonEntry['masterStatus'], t: Translate): string {
	if (status === 'honorary') return t('admin.contacts.badgeMasterHonorary');
	if (status === 'former') return t('admin.contacts.badgeMasterFormer');
	return t('admin.contacts.badgeMaster');
}
