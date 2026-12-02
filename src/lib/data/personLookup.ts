import type { Pathname } from '#lib/i18n/routing';
import { staticAsset } from '#lib/utils/asset';
import type { Visibility } from '#lib/config/visibility';
import { CONTACT_ENTITY_TYPES, type ContactEntityType } from '#lib/schemas/graduateContacts';
import { matchesQuery } from '#lib/utils/searchQuery';
import { EXPERTS, expertPath, type Expert } from './experts';
import { FRIENDS, FRIENDS_DIR, type Friend } from './friends';
import { ALL_GRADUATES } from './graduateLookup';
import {
	graduateAddress,
	graduatePhoto,
	graduateProfilePath,
	type GraduateIndexEntry,
	type GraduateKind
} from './graduates';
import { MASTERS, type Master, type MasterStatus } from './masters';

export { CONTACT_ENTITY_TYPES, type ContactEntityType };

export type PersonCategory = 'graduate' | 'student' | 'master' | 'expert' | 'friend';
export type PersonFilterCategory = 'all' | PersonCategory | 'unlinked';

export interface PersonEntry {
	/** Канонічний ключ контакту й ID документа у Firestore. */
	key: string;
	entityType: ContactEntityType;
	entityId: string;
	graduateId?: string;
	masterId?: string;
	expertSlug?: string;
	friendSlug?: string;
	name: string;
	nameEn?: string;
	graduateKind?: GraduateKind;
	graduationYear: number | null;
	masterStatus?: MasterStatus;
	roleTitle?: string;
	city?: string;
	visibility?: Visibility;
	avatarUrl?: string;
	profilePath: Pathname | null;
	graduate?: GraduateIndexEntry;
	master?: Master;
	categories: readonly PersonCategory[];
	searchFields: readonly (string | number | undefined | null)[];
}

export interface ContactRefLike {
	id?: string;
	graduateId?: string;
	entityType?: ContactEntityType;
	entityId?: string;
}

export function personKey(entityType: ContactEntityType, entityId: string): string {
	return entityType === 'graduate' ? entityId : `${entityType}:${entityId}`;
}

export function parsePersonKey(raw: string): { entityType: ContactEntityType; entityId: string } | null {
	const trimmed = raw.trim();
	if (!trimmed) return null;
	for (const type of CONTACT_ENTITY_TYPES) {
		const prefix = `${type}:`;
		if (trimmed.startsWith(prefix)) {
			const entityId = trimmed.slice(prefix.length).trim();
			return entityId ? { entityType: type, entityId } : null;
		}
	}
	return { entityType: 'graduate', entityId: trimmed };
}

function graduateCategory(kind?: GraduateKind): PersonCategory {
	if (kind === 'student') return 'student';
	if (kind === 'friend') return 'friend';
	if (kind === 'festivalGuest') return 'expert';
	return 'graduate';
}

function buildRegistry(): {
	all: PersonEntry[];
	byKey: Map<string, PersonEntry>;
	byMasterId: Map<string, PersonEntry>;
	byExpertSlug: Map<string, PersonEntry>;
	byFriendSlug: Map<string, PersonEntry>;
} {
	const masterByGradId = new Map<string, Master>();
	for (const m of MASTERS) {
		if (m.alsoGraduateId) masterByGradId.set(m.alsoGraduateId, m);
	}

	const friendByExpertSlug = new Map<string, Friend>();
	for (const f of FRIENDS) {
		if (f.expertSlug) friendByExpertSlug.set(f.expertSlug, f);
	}

	const all: PersonEntry[] = [];
	const byKey = new Map<string, PersonEntry>();
	const byMasterId = new Map<string, PersonEntry>();
	const byExpertSlug = new Map<string, PersonEntry>();
	const byFriendSlug = new Map<string, PersonEntry>();

	const register = (entry: PersonEntry) => {
		all.push(entry);
		byKey.set(entry.key, entry);
		if (entry.masterId) byMasterId.set(entry.masterId, entry);
		if (entry.expertSlug) byExpertSlug.set(entry.expertSlug, entry);
		if (entry.friendSlug) byFriendSlug.set(entry.friendSlug, entry);
	};

	for (const g of ALL_GRADUATES) {
		const dualMaster = masterByGradId.get(g.id);
		const cat = graduateCategory(g.kind);
		const categories: PersonCategory[] = dualMaster ? [cat, 'master'] : [cat];
		register({
			key: g.id,
			entityType: 'graduate',
			entityId: g.id,
			graduateId: g.id,
			masterId: dualMaster?.id,
			name: g.name,
			nameEn: dualMaster?.displayNameEn || dualMaster?.fullNameEn,
			graduateKind: g.kind,
			graduationYear: g.graduationYear,
			masterStatus: dualMaster?.status,
			roleTitle: dualMaster?.roleTitle,
			visibility: g.visibility,
			avatarUrl: g.hasPhoto ? graduatePhoto(g.slug, 96) : dualMaster?.photo,
			profilePath: graduateProfilePath(graduateAddress(g)),
			graduate: g,
			master: dualMaster,
			categories,
			searchFields: [
				g.name,
				g.id,
				g.slug,
				g.code,
				...(g.graduationYears ?? [g.graduationYear]),
				dualMaster?.displayName,
				dualMaster?.fullName,
				dualMaster?.displayNameEn,
				dualMaster?.fullNameEn,
				dualMaster?.roleTitle
			]
		});
	}

	for (const m of MASTERS) {
		if (m.alsoGraduateId && byKey.has(m.alsoGraduateId)) continue;
		const key = personKey('master', m.id);
		register({
			key,
			entityType: 'master',
			entityId: m.id,
			masterId: m.id,
			name: m.displayName || m.fullName,
			nameEn: m.displayNameEn || m.fullNameEn,
			graduationYear: null,
			masterStatus: m.status,
			roleTitle: m.roleTitle,
			visibility: m.visibility,
			avatarUrl: m.photo,
			profilePath: `/residents/adults/${m.slug}` as Pathname,
			master: m,
			categories: ['master'],
			searchFields: [
				m.displayName,
				m.fullName,
				m.displayNameEn,
				m.fullNameEn,
				m.id,
				m.slug,
				m.roleTitle,
				...(m.subjects ?? [])
			]
		});
	}

	for (const e of EXPERTS as readonly Expert[]) {
		const linkedFriend = friendByExpertSlug.get(e.slug);
		const key = personKey('expert', e.slug);
		const categories: PersonCategory[] = linkedFriend ? ['expert', 'friend'] : ['expert'];
		const latestTitle = e.titles.length
			? [...e.titles].sort((a, b) => b.year - a.year)[0]?.text
			: undefined;
		register({
			key,
			entityType: 'expert',
			entityId: e.slug,
			expertSlug: e.slug,
			friendSlug: linkedFriend?.slug,
			name: e.name,
			nameEn: e.nameEn,
			graduationYear: null,
			roleTitle: linkedFriend ? linkedFriend.role.uk : latestTitle,
			city: e.city,
			avatarUrl: e.photo ? staticAsset(e.photo) : linkedFriend ? staticAsset(`${FRIENDS_DIR}/${linkedFriend.slug}-480.webp`) : undefined,
			profilePath: expertPath(e.slug),
			categories,
			searchFields: [
				e.name,
				e.nameEn,
				e.slug,
				e.city,
				...e.titles.map((t) => t.text),
				linkedFriend?.name,
				linkedFriend?.nameEn,
				linkedFriend?.role.uk
			]
		});
	}

	for (const f of FRIENDS) {
		if (f.expertSlug && byExpertSlug.has(f.expertSlug)) continue;
		const key = personKey('friend', f.slug);
		register({
			key,
			entityType: 'friend',
			entityId: f.slug,
			friendSlug: f.slug,
			name: f.name,
			nameEn: f.nameEn,
			graduationYear: null,
			roleTitle: f.role.uk,
			avatarUrl: staticAsset(`${FRIENDS_DIR}/${f.slug}-480.webp`),
			profilePath: '/projects/galaxy-graduates/friends' as Pathname,
			categories: ['friend'],
			searchFields: [f.name, f.nameEn, f.slug, f.role.uk, f.role.en]
		});
	}

	return { all, byKey, byMasterId, byExpertSlug, byFriendSlug };
}

const REGISTRY = buildRegistry();

export const ALL_PEOPLE: readonly PersonEntry[] = REGISTRY.all;

let sortedUkCache: readonly PersonEntry[] | null = null;

export function getPeopleSortedUk(): readonly PersonEntry[] {
	if (!sortedUkCache) {
		sortedUkCache = [...ALL_PEOPLE].sort((a, b) => a.name.localeCompare(b.name, 'uk'));
	}
	return sortedUkCache;
}

export function getPersonByKey(key: string | null | undefined): PersonEntry | undefined {
	if (!key) return undefined;
	const parsed = parsePersonKey(key);
	if (!parsed) return undefined;
	return resolvePersonByRef({ entityType: parsed.entityType, entityId: parsed.entityId });
}

export function resolvePersonByRef(ref: ContactRefLike | null | undefined): PersonEntry | undefined {
	if (!ref) return undefined;
	if (ref.entityType && ref.entityId) {
		if (ref.entityType === 'master') return REGISTRY.byMasterId.get(ref.entityId);
		if (ref.entityType === 'expert') return REGISTRY.byExpertSlug.get(ref.entityId);
		if (ref.entityType === 'friend') return REGISTRY.byFriendSlug.get(ref.entityId);
		return REGISTRY.byKey.get(ref.entityId);
	}
	if (ref.graduateId) {
		return REGISTRY.byKey.get(ref.graduateId);
	}
	if (ref.id && !ref.id.startsWith('unlinked_')) {
		return REGISTRY.byKey.get(ref.id);
	}
	return undefined;
}

export function matchesPersonQuery(person: PersonEntry, query: string): boolean {
	return matchesQuery(person.searchFields, query);
}
