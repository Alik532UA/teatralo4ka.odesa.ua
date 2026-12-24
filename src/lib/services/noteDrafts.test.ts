import { describe, expect, it } from 'vitest';
import { NoteDrafts } from './noteDrafts.svelte';

const first = { id: 'a', moderatorNote: 'з бази' };
const second = { id: 'b' };

describe('незбережені нотатки модератора', () => {
	it('перехід до іншої заявки не губить написаного', () => {
		const notes = new NoteDrafts();
		notes.edit(first, 'моє');
		expect(notes.textFor(second)).toBe('');
		notes.edit(second, 'друга');
		expect([notes.textFor(first), notes.textFor(second)]).toEqual(['моє', 'друга']);
	});

	it('стерте до порожнього — теж зміна, а повернене до збереженого — ні', () => {
		const notes = new NoteDrafts();
		notes.edit(first, '');
		expect(notes.textFor(first)).toBe('');
		expect(notes.has(first)).toBe(true);
		notes.edit(first, 'з бази');
		expect(notes.pending).toBe(false);
	});

	it('дописане під час запису лишається незбереженим', () => {
		const notes = new NoteDrafts();
		notes.edit(first, 'перше ');
		notes.saved('a', 'перше');
		expect(notes.pending).toBe(false);
		notes.edit(first, 'перше і друге');
		notes.saved('a', 'перше');
		expect(notes.textFor(first)).toBe('перше і друге');
	});
});
