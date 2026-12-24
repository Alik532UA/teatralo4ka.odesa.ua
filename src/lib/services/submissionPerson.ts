import { DIRECT_GRADUATES, LINKED_GRADUATES } from '#lib/data/graduates';
import { createNameMatcher, normalizeName } from '#lib/utils/participantMatch';

/**
 * Чия це заявка: чи є вже на сайті сторінка цієї людини.
 *
 * Порядок: заявлене доповнення (`existingGraduateId`) → ім’я → нікнейм. Чужа
 * аватарка під заявкою гірша за порожню, тому однофамільців без нікнейма не
 * вгадуємо, а нікнейм без жодного спільного слова в імені не рахуємо: адресу
 * міг просто зайняти хтось інший.
 */
export interface PersonEntry {
	id: string;
	slug: string;
	name: string;
	code?: string;
	aliases?: string[];
}

export interface SubmissionIdentity {
	name: string;
	nickname?: string;
	existingGraduateId?: string;
}

const words = (name: string) => normalizeName(name).replace(/[()]/g, ' ').split(' ').filter(Boolean);

export function createPersonFinder<T extends PersonEntry>(people: readonly T[]) {
	const matchName = createNameMatcher(people);
	const byId = new Map(people.map((person) => [person.id, person]));
	const byAddress = new Map<string, T>();
	const namesakes = new Map<string, number>();
	for (const person of people) {
		for (const address of [person.code, person.slug, ...(person.aliases ?? [])]) {
			if (address) byAddress.set(address.toLowerCase(), person);
		}
		const name = normalizeName(person.name);
		namesakes.set(name, (namesakes.get(name) ?? 0) + 1);
	}

	return ({ name, nickname, existingGraduateId }: SubmissionIdentity): T | null => {
		const declared = existingGraduateId ? byId.get(existingGraduateId) : undefined;
		if (declared) return declared;

		const byName = (namesakes.get(normalizeName(name)) ?? 0) > 1 ? null : matchName(name);
		if (byName) return byName;

		const address = nickname?.trim().replace(/^\//, '').toLowerCase();
		const byNickname = address ? byAddress.get(address) : undefined;
		if (!byNickname) return null;
		const known = new Set(words(byNickname.name));
		return words(name).some((word) => known.has(word)) ? byNickname : null;
	};
}

export const findSubmissionPerson = createPersonFinder([...LINKED_GRADUATES, ...DIRECT_GRADUATES]);
