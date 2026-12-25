/**
 * Чи є контакт із заявки вже в приватній базі.
 *
 * Звіряються самі канали (телефон, Telegram), а не лише людина: кнопка «У базу
 * контактів» не повинна вдавати, що номера досі нема. Але один номер буває на
 * двох (телефон мами в брата й сестри), тому чужий запис — не причина ховати
 * кнопку.
 */
import type { GraduateContact } from '#lib/schemas/graduateContacts';
import { normalizePhoneNumber } from './contactLinks';

export type ContactMatch =
	| { state: 'new' }
	/** `saved` — усе вже є; `partial` — у цієї людини бракує каналу; `other` — канал записаний на іншу. */
	| { state: 'saved' | 'partial' | 'other'; contact: GraduateContact };

interface Query {
	phones: string[];
	telegrams: string[];
	name: string;
	personId?: string;
}

const телефон = (value: string) => normalizePhoneNumber(value) ?? value.trim();
const нік = (value: string) => value.replace(/^@+/, '').trim().toLowerCase();
const імʼя = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

const канали = (phones: string[], telegrams: string[]) => [
	...phones.map(телефон),
	...telegrams.map((t) => `@${нік(t)}`)
];

export function matchContact(contacts: readonly GraduateContact[], query: Query): ContactMatch {
	const wanted = канали(query.phones, query.telegrams);
	const withChannel = contacts.filter((c) =>
		канали(c.phones, c.telegrams).some((value) => wanted.includes(value))
	);
	const own = contacts.filter(
		(c) => (query.personId && c.graduateId === query.personId) || імʼя(c.name) === імʼя(query.name)
	);
	// Свій запис із тим самим каналом, а без нього — будь-який свій (доповнити, а не плодити другий).
	const mine = own.find((c) => withChannel.includes(c)) ?? own[0];
	if (mine) {
		const has = own.flatMap((c) => канали(c.phones, c.telegrams));
		return { state: wanted.every((value) => has.includes(value)) ? 'saved' : 'partial', contact: mine };
	}
	return withChannel[0] ? { state: 'other', contact: withChannel[0] } : { state: 'new' };
}
