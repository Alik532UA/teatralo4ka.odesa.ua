import { describe, expect, it } from 'vitest';
import {
	ACCESS_FORM_EMBED_URL,
	ACCESS_FORM_URL,
	DUTIES,
	REQUIRED_VIDEOS_MINUTES,
	REQUIRED_VIDEO_IDS,
	SHOWN_VIDEOS,
	TABLES_FOLDER_LINK,
	TEST_LINKS,
	VIDEOS,
	buildReadyMessage,
	durationSeconds,
	isReadyInputComplete,
	tidy
} from './teacherGuide';
import {
	afterFill,
	afterStart,
	canRestart,
	dutiesDone,
	initialState,
	jumpTarget,
	normalizeState,
	previousStep,
	progressOf,
	videosDone,
	type GuideState
} from './teacherGuideFlow';

const state = (patch: Partial<GuideState>): GuideState => ({ ...initialState(), ...patch });

describe('опитувальник для викладачів: дані', () => {
	it('усі посилання — https, відео — з 11-символьним ідентифікатором YouTube', () => {
		const urls = [
			ACCESS_FORM_URL,
			ACCESS_FORM_EMBED_URL,
			TABLES_FOLDER_LINK.url,
			...TEST_LINKS.map((l) => l.url)
		];
		for (const url of urls) expect(new URL(url).protocol, url).toBe('https:');
		for (const v of VIDEOS) expect(v.youtubeId, v.id).toMatch(/^[\w-]{11}$/);
	});

	it('форма вбудовується з docs.google.com (так дозволяє CSP сайту)', () => {
		expect(new URL(ACCESS_FORM_EMBED_URL).hostname).toBe('docs.google.com');
		expect(ACCESS_FORM_EMBED_URL).toContain('embedded=true');
	});

	it('ключі відео, посилань і обов’язків унікальні', () => {
		const all = [
			...VIDEOS.map((v) => v.id),
			TABLES_FOLDER_LINK.id,
			...TEST_LINKS.map((l) => l.id),
			...DUTIES.master.map((d) => d.id),
			...DUTIES.teacher.map((d) => d.id)
		];
		expect(new Set(all).size).toBe(all.length);
	});

	it('обов’язкові відео показуються, а прихованих серед обов’язкових немає', () => {
		expect(REQUIRED_VIDEO_IDS.length).toBeGreaterThan(0);
		for (const id of REQUIRED_VIDEO_IDS) {
			expect(SHOWN_VIDEOS.map((v) => v.id)).toContain(id);
		}
		expect(VIDEOS.filter((v) => v.required && !v.shown)).toEqual([]);
	});

	it('тривалість відео: «6:55» — 415 с, сміття — 0, сума в хвилинах додатна', () => {
		expect(durationSeconds('6:55')).toBe(415);
		expect(durationSeconds(' 0:44 ')).toBe(44);
		expect(durationSeconds('скоро')).toBe(0);
		expect(durationSeconds('1:75')).toBe(0);
		expect(REQUIRED_VIDEOS_MINUTES).toBeGreaterThan(0);
	});

	it('в українських текстах один вид апострофа (’)', () => {
		const texts = [
			TABLES_FOLDER_LINK.label,
			TABLES_FOLDER_LINK.hint,
			...TEST_LINKS.flatMap((l) => [l.label, l.hint]),
			...VIDEOS.map((v) => v.title),
			...[...DUTIES.master, ...DUTIES.teacher].map((d) => d.text)
		];
		expect(texts.filter((t) => t.includes("'"))).toEqual([]);
	});
});

describe('повідомлення «все заповнено»', () => {
	const teacher = { surname: 'Іваненко', groups: '2Т-4, 6Т-17', role: 'teacher' as const };

	it('містить слово «все» і групи; текст майстра курсу — теж', () => {
		for (const role of ['teacher', 'master'] as const) {
			const text = buildReadyMessage({ ...teacher, role });
			expect(text, role).toMatch(/(^|\W)все(\W|$)/i);
			expect(text).toContain('Іваненко');
			expect(text).toContain('2Т-4, 6Т-17');
		}
		expect(buildReadyMessage({ ...teacher, role: 'master' })).toContain('майстер курсу');
	});

	it('прибирає зайві пробіли й переноси з полів', () => {
		expect(tidy('  2Т-4,\n 6Т-17  ')).toBe('2Т-4, 6Т-17');
		expect(buildReadyMessage({ ...teacher, groups: ' 2Т-4 \n' })).toContain('(групи: 2Т-4)');
	});

	it('без прізвища чи груп повідомлення не вважається готовим', () => {
		expect(isReadyInputComplete(teacher)).toBe(true);
		expect(isReadyInputComplete({ ...teacher, surname: ' ' })).toBe(false);
		expect(isReadyInputComplete({ ...teacher, groups: '' })).toBe(false);
	});
});

describe('послідовність кроків', () => {
	it('«так» веде до вибору дії, «ні» і «не знаю, що це» — до відео', () => {
		expect(afterStart('yes')).toBe('hub');
		expect(afterStart('no')).toBe('videos');
		expect(afterStart('unknown')).toBe('videos');
	});

	it('«Продовжити» вмикається лише коли позначені всі обов’язкові відео', () => {
		expect(videosDone([])).toBe(false);
		expect(videosDone(REQUIRED_VIDEO_IDS.slice(1))).toBe(false);
		expect(videosDone([...REQUIRED_VIDEO_IDS])).toBe(true);
	});

	it('«Я все заповнив» вмикається лише з усіма обов’язками своєї ролі', () => {
		expect(dutiesDone(null, [])).toBe(false);
		expect(dutiesDone('teacher', [])).toBe(false);
		expect(dutiesDone('teacher', DUTIES.teacher.map((d) => d.id))).toBe(true);
		// Обов’язки майстра не зараховуються викладачу, і навпаки.
		expect(dutiesDone('master', DUTIES.teacher.map((d) => d.id))).toBe(false);
	});

	it('майстер курсу ще перевіряє таблицю, решта пише одразу', () => {
		expect(afterFill('master')).toBe('check');
		expect(afterFill('teacher')).toBe('report');
	});

	it('«Назад» повертає туди, звідки прийшли', () => {
		expect(previousStep(state({ step: 'videos', experience: 'no' }))).toBe('start');
		expect(previousStep(state({ step: 'access', experience: 'no' }))).toBe('videos');
		expect(previousStep(state({ step: 'hub', experience: 'yes' }))).toBe('start');
		expect(previousStep(state({ step: 'remind', experience: 'yes' }))).toBe('hub');
		expect(previousStep(state({ step: 'fill', experience: 'yes' }))).toBe('hub');
		// Новий викладач після форми йде одразу до таблиць, тож і назад — до форми.
		expect(previousStep(state({ step: 'fill', experience: 'no', requested: true }))).toBe('access');
		expect(previousStep(state({ step: 'fill', experience: 'unknown' }))).toBe('access');
		expect(previousStep(state({ step: 'report', role: 'master' }))).toBe('check');
		expect(previousStep(state({ step: 'report', role: 'teacher' }))).toBe('fill');
	});

	it('«Почати спочатку» не показується на першому кроці', () => {
		expect(canRestart(initialState())).toBe(false);
		expect(canRestart(state({ step: 'videos' }))).toBe(true);
	});
});

describe('стан зі сховища браузера не довіряється', () => {
	it('сміття дає початковий стан', () => {
		for (const junk of [null, undefined, 'x', 42, [], { step: 'nonsense' }]) {
			expect(normalizeState(junk)).toEqual(initialState());
		}
	});

	it('відкидає невідомі відео й обов’язки чужої ролі', () => {
		const out = normalizeState({
			step: 'fill',
			experience: 'yes',
			role: 'teacher',
			watched: ['v01', 'gone', 7],
			duties: [DUTIES.teacher[0].id, DUTIES.master[0].id, 'gone']
		});
		expect(out.watched).toEqual(['v01']);
		expect(out.duties).toEqual([DUTIES.teacher[0].id]);
	});

	it('«вибір» і «нагадування» бувають лише в тих, хто вже заповнював', () => {
		expect(normalizeState({ step: 'hub', experience: 'yes' }).step).toBe('hub');
		expect(normalizeState({ step: 'remind', experience: 'yes' }).step).toBe('remind');
		expect(normalizeState({ step: 'hub', experience: 'no' }).step).toBe('fill');
		expect(normalizeState({ step: 'remind', experience: 'unknown' }).step).toBe('fill');
	});

	it('не пускає на крок, для якого немає відповідей', () => {
		expect(normalizeState({ step: 'fill' }).step).toBe('start');
		expect(normalizeState({ step: 'videos', experience: 'yes' }).step).toBe('start');
		expect(normalizeState({ step: 'report', experience: 'yes' }).step).toBe('fill');
		expect(normalizeState({ step: 'report', experience: 'yes', role: 'master' }).step).toBe(
			'report'
		);
	});

	it('зберігає коректний стан без змін', () => {
		const ok = state({
			step: 'access',
			experience: 'no',
			watched: [...REQUIRED_VIDEO_IDS],
			requested: true
		});
		expect(normalizeState(JSON.parse(JSON.stringify(ok)))).toEqual(ok);
	});
});

describe('степер «Крок N з M»', () => {
	const NEW = ['start', 'videos', 'access', 'fill', 'check', 'report'] as const;
	const RETURNING = ['start', 'hub', 'remind', 'fill', 'check', 'report'] as const;

	it('до відповіді показано довгий шлях (5 кроків), після «так» — короткий (4)', () => {
		const fresh = progressOf(initialState());
		expect(fresh.steps).toHaveLength(5);
		expect(fresh.current).toBe(0);
		expect(progressOf(state({ step: 'hub', experience: 'yes' })).steps).toHaveLength(4);
		expect(progressOf(state({ step: 'videos', experience: 'unknown' })).steps).toHaveLength(5);
	});

	it('«нагадування» і «перевірка» не додають кроків, а лишаються в «Виборі» й «Таблицях»', () => {
		const remind = progressOf(state({ step: 'remind', experience: 'yes' }));
		expect(remind.steps[remind.current].id).toBe('hub');
		const check = progressOf(state({ step: 'check', experience: 'no', role: 'master' }));
		expect(check.steps[check.current].id).toBe('fill');
		// Усього «з N» не залежить від ролі: майстер не отримує зайвий крок посеред шляху.
		expect(check.steps).toHaveLength(progressOf(state({ step: 'fill', experience: 'no' })).steps.length);
	});

	it('номер кроку лише зростає вздовж шляху, а останній екран — останній пункт', () => {
		for (const [experience, path] of [
			['no', NEW],
			['yes', RETURNING]
		] as const) {
			const numbers = path.map((step) => progressOf(state({ step, experience })).current);
			expect(numbers, experience).toEqual([...numbers].sort((a, b) => a - b));
			const last = progressOf(state({ step: 'report', experience }));
			expect(last.current).toBe(last.steps.length - 1);
		}
	});

	it('кожен пункт має короткий підпис і унікальний ключ', () => {
		for (const experience of ['yes', 'no'] as const) {
			const { steps } = progressOf(state({ step: 'start', experience }));
			expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
			for (const s of steps) expect(s.label.length).toBeLessThanOrEqual(14);
		}
	});
});

describe('перехід по степеру', () => {
	it('пройдений пункт відкриває свій крок, у тому числі не лише попередній', () => {
		const report = state({ step: 'report', experience: 'no', role: 'teacher' });
		expect(jumpTarget(report, 'fill')).toBe('fill');
		expect(jumpTarget(report, 'access')).toBe('access');
		expect(jumpTarget(report, 'videos')).toBe('videos');
		expect(jumpTarget(report, 'start')).toBe('start');
	});

	it('поточний і майбутні пункти не клікаються: вперед степер не веде', () => {
		const videos = state({ step: 'videos', experience: 'no' });
		expect(jumpTarget(videos, 'videos')).toBeNull();
		expect(jumpTarget(videos, 'access')).toBeNull();
		expect(jumpTarget(videos, 'report')).toBeNull();
	});

	it('невідомий ключ нічого не робить', () => {
		expect(jumpTarget(state({ step: 'report', experience: 'no' }), 'zzz')).toBeNull();
	});

	it('на короткому шляху «Вибір» відкриває хаб, а «Нагадування» лишається під ним', () => {
		const fill = state({ step: 'fill', experience: 'yes' });
		expect(jumpTarget(fill, 'hub')).toBe('hub');
		expect(jumpTarget(state({ step: 'remind', experience: 'yes' }), 'start')).toBe('start');
		// З екрана перевірки пункт «Таблиці» є поточним, тож він не клікається.
		expect(jumpTarget(state({ step: 'check', experience: 'yes', role: 'master' }), 'fill')).toBeNull();
	});
});

