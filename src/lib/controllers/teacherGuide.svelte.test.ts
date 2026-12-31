import { beforeEach, describe, expect, it, vi } from 'vitest';

// Сховище браузера підміняємо пам'яттю: фасад `storage` поза браузером мовчить,
// а піднімати заради цього jsdom (як і дозволяти його в переліку середовищ)
// немає потреби: перевіряється логіка кроків, а не localStorage.
const memory = vi.hoisted(() => new Map<string, string>());
vi.mock('../services/storage', () => ({
	storage: {
		get: (key: string) => memory.get(key) ?? null,
		set: (key: string, value: string) => (memory.set(key, value), true),
		remove: (key: string) => void memory.delete(key)
	}
}));
import { DUTIES, REQUIRED_VIDEO_IDS } from '../data/teacherGuide';
import { videosDone, dutiesDone } from '../data/teacherGuideFlow';
import { TeacherGuideController } from './teacherGuide.svelte';

/**
 * Дії вікон підтвердження («Так, я переглянув(ла) кожне відео», «Так, усе це
 * заповнено») ставлять галочки за людину й одразу ведуть далі. Тому перевіряємо
 * саме наслідок: після підтвердження умова, яку чекала кнопка, справді
 * виконана, а збережений прогрес відновлюється з тими самими галочками.
 */
describe('опитувальник: вікна підтвердження і степер', () => {
	beforeEach(() => memory.clear());

	it('«Так, переглянув(ла)» позначає всі обов’язкові відео, зберігає вже поставлені й іде далі', () => {
		const guide = new TeacherGuideController();
		guide.answerStart('no');
		guide.toggleVideo(REQUIRED_VIDEO_IDS[0]);
		expect(videosDone(guide.state.watched)).toBe(false);

		guide.confirmVideos();

		expect(videosDone(guide.state.watched)).toBe(true);
		expect(guide.state.step).toBe('access');
		// Перше відео не позначається вдруге.
		expect(guide.state.watched.filter((id) => id === REQUIRED_VIDEO_IDS[0])).toHaveLength(1);

		const reloaded = new TeacherGuideController();
		reloaded.restore();
		expect(reloaded.state.step).toBe('access');
		expect(videosDone(reloaded.state.watched)).toBe(true);
	});

	it('«Так, усе заповнено» ставить галочки ролі й веде до наступного кроку', () => {
		for (const role of ['teacher', 'master'] as const) {
			const guide = new TeacherGuideController();
			guide.answerStart('yes');
			guide.goTo('fill');
			guide.chooseRole(role);
			expect(dutiesDone(role, guide.state.duties)).toBe(false);

			guide.confirmDuties();

			expect(guide.state.duties).toEqual(DUTIES[role].map((d) => d.id));
			expect(dutiesDone(role, guide.state.duties)).toBe(true);
			expect(guide.state.step).toBe(role === 'master' ? 'check' : 'report');
		}
	});

	it('без обраної ролі підтвердження обов’язків нічого не робить', () => {
		const guide = new TeacherGuideController();
		guide.answerStart('yes');
		guide.goTo('fill');
		guide.confirmDuties();
		expect(guide.state.step).toBe('fill');
		expect(guide.state.duties).toEqual([]);
	});

	it('натискання на пройдений пункт степера повертає на цей крок, а майбутній ігнорує', () => {
		const guide = new TeacherGuideController();
		guide.answerStart('no');
		guide.confirmVideos();
		expect(guide.state.step).toBe('access');

		guide.jumpTo('report');
		expect(guide.state.step).toBe('access');

		guide.jumpTo('videos');
		expect(guide.state.step).toBe('videos');
		// Галочки при поверненні лишаються: людина не мусить ставити їх знову.
		expect(videosDone(guide.state.watched)).toBe(true);

		guide.jumpTo('start');
		expect(guide.state.step).toBe('start');
	});
});
