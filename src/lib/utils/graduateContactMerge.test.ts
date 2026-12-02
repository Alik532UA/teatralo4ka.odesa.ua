import { describe, expect, it } from 'vitest';
import {
	buildContactDocId,
	collectContactChannels,
	mergeDraftWithExisting,
	prepareValidatedContact
} from './graduateContactMerge';

describe('graduateContactMerge', () => {
	it('будує стабільні ID без колізій між випускниками й працівниками/фахівцями', () => {
		expect(buildContactDocId({ entityType: 'graduate', entityId: 'alik-zapolnov', name: 'Алік' })).toBe(
			'alik-zapolnov'
		);
		expect(buildContactDocId({ entityType: 'master', entityId: 'fedir-tkach', name: 'Федір' })).toBe(
			'master:fedir-tkach'
		);
		expect(
			buildContactDocId({ entityType: 'expert', entityId: 'bohdan-strutynskyi', name: 'Богдан' })
		).toBe('expert:bohdan-strutynskyi');
		expect(buildContactDocId({ name: 'Гість', existingId: 'unlinked_gist_123' })).toBe(
			'unlinked_gist_123'
		);
		expect(buildContactDocId({ name: 'Новий Гість' }, () => 'abc123')).toMatch(
			/^unlinked_.*_abc123$/
		);
	});

	it('валідує не-випускника без підмішування graduateId', () => {
		const prepared = prepareValidatedContact('master:fedir-tkach', {
			entityType: 'master',
			entityId: 'fedir-tkach',
			name: 'Федір Ткач',
			phones: ['+380931112233'],
			telegrams: ['@ftkach'],
			note: 'Керівник'
		});
		expect(prepared.entityType).toBe('master');
		expect(prepared.entityId).toBe('fedir-tkach');
		expect(prepared.graduateId).toBe('');
		expect(prepared.telegrams).toEqual(['ftkach']);
	});

	it('обʼєднує чернетку з наявним контактом без втрати даних', () => {
		const merged = mergeDraftWithExisting(
			{
				phones: ['+380931112233'],
				hiddenTelegramPhones: ['+380931112233'],
				telegrams: ['old_tg'],
				note: 'Стара нотатка'
			},
			{
				phones: ['+380671112233', '+380931112233'],
				hiddenTelegramPhones: [],
				telegrams: ['new_tg', 'OLD_TG'],
				note: 'Нова нотатка'
			}
		);
		expect(merged.phones).toEqual([
			{ value: '+380671112233', hideTg: false },
			{ value: '+380931112233', hideTg: true }
		]);
		expect(merged.telegrams).toEqual(['@old_tg', '@new_tg']);
		expect(merged.note).toBe('Стара нотатка; Нова нотатка');
	});

	it('збирає та нормалізує канали з рядків форми', () => {
		const res = collectContactChannels(
			[
				{ value: '093 111 22 33', hideTg: true },
				{ value: '+380931112233', hideTg: false }
			],
			[{ value: 'https://t.me/test_user' }, { value: '@TEST_USER' }]
		);
		expect(res.phones).toEqual(['+380931112233']);
		expect(res.hiddenTelegramPhones).toEqual(['+380931112233']);
		expect(res.telegrams).toEqual(['test_user']);
	});
});
