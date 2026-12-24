// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getPlayById, playsByIds } from './plays';
import { FULL_PLAYS as PLAYS } from './plays.server';
import { GRADUATES } from './graduates';
import { createNameMatcher } from '#lib/utils/participantMatch';
import { GROUPS } from './groups';
import { FESTIVALS } from './festivals';
import { LOCAL_IMAGE_SIZES } from '#lib/config/localImages';
import { parseVideoUrl } from '#lib/utils/videoEmbed';
import mastersIndex from './masters.index.json';
import type { MasterIndexEntry } from './masters';
import { зібрати, ЦІЛЬ } from '../../../scripts/build-play-core';

/**
 * Цілісність реєстру вистав.
 *
 * ## Що саме тут стережеться
 *
 * Реєстр з'явився, щоб вистава перестала бути трьома незалежними записами. Але
 * сам собою він цього не гарантує: щойно два записи опишуть ту саму виставу
 * того самого року, дублювання повернеться — тільки тепер усередині реєстру,
 * де його ще важче помітити.
 *
 * Тому головна перевірка тут — не «поле заповнене», а «та сама подія не
 * трапляється двічі». Подія при цьому впізнається трійкою «назва + рік +
 * група», і це не педантизм: див. коментар біля самої перевірки.
 *
 * ## Зворотний експеримент (AI-AGENT-PITFALLS-v9 § 1.1)
 *
 * Проведено на двох дефектах: доданий другий запис із тією самою назвою, роком
 * і групою — впала перевірка на повтори; ключ у групі змінено на неіснуючий —
 * впала перевірка посилань. Обидві назвали саме той запис.
 *
 * Третій дефект знайшовся сам, і саме він і виправив правило: ключ без групи
 * склеїв два різні покази, і помітити це вдалося лише тому, що у Ткача стало
 * 78 вистав замість 80.
 */
const norm = (s: string) =>
	s
		.toLowerCase()
		.replace(/[«»"'’ʼ]/g, '')
		.replace(/ё/g, 'е')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();

describe('реєстр вистав', () => {
	it('перевірка жива: реєстр не порожній', () => {
		expect(PLAYS.length).toBeGreaterThan(100);
	});

	it('ключі унікальні', () => {
		const seen = new Map<string, number>();
		for (const p of PLAYS) seen.set(p.id, (seen.get(p.id) ?? 0) + 1);
		const dupes = [...seen].filter(([, n]) => n > 1).map(([id, n]) => `${id} × ${n}`);
		expect(dupes, `повтори ключів:\n  ${dupes.join('\n  ')}`).toEqual([]);
	});

	it('ключ придатний для адреси', () => {
		const bad = PLAYS.filter((p) => !/^[a-z0-9-]+$/.test(p.id)).map((p) => p.id);
		expect(bad, `не годиться в адресу:\n  ${bad.join('\n  ')}`).toEqual([]);
	});

	/*
	 * Подія — це «назва + рік + ГРУПА», а не «назва + рік».
	 *
	 * Ключем без групи два різні покази склеюються в один, і половина даних
	 * зникає мовчки. Заміряно на живому прикладі: «Уривки з класики» 2015 йшли
	 * групою ГруФФиш у школі й групою 4-РТЗ в ОТХУ; «Показ етюдів» 2024 —
	 * двома «Інтенсивами» під номерами 57 і 58. Перший варіант цього гейта
	 * дозволив їх склеїти, і виявилося це лише тим, що у Ткача стало 78 вистав
	 * замість 80.
	 */
	it('назва разом із роком і групою не трапляється двічі', () => {
		const seen = new Map<string, string[]>();
		for (const p of PLAYS) {
			const key = `${norm(p.title)} · ${p.year} · ${p.theatreGroup ?? '—'}`;
			seen.set(key, [...(seen.get(key) ?? []), p.id]);
		}
		const dupes = [...seen].filter(([, ids]) => ids.length > 1).map(([k, ids]) => `${k} → ${ids.join(', ')}`);
		expect(dupes, `та сама подія двома записами:\n  ${dupes.join('\n  ')}`).toEqual([]);
	});

	it('рік правдоподібний, назва не порожня', () => {
		const bad = PLAYS.filter((p) => !p.title.trim() || p.year < 1990 || p.year > 2035).map(
			(p) => `${p.id}: «${p.title}» ${p.year}`
		);
		expect(bad, `непридатні записи:\n  ${bad.join('\n  ')}`).toEqual([]);
	});

	/*
	 * Знімок, на який посилається реєстр, мусить існувати І мати розмір у мапі.
	 *
	 * Банер бере `width`/`height` з `LOCAL_IMAGE_SIZES` через `imageSize(photo)`
	 * — і для шляху, якого в мапі немає, це `undefined.width`, тобто сторінка
	 * падає вже в браузері, а не на збірці. Файл без запису в мапі й запис без
	 * файлу — обидва тихі; `localImages.test.ts` ловить лише другий випадок.
	 * Перевіряються всі три реєстри з банером, бо помилка в них однакова.
	 */
	it('кожен знімок із реєстрів лежить у static і має розмір у localImages', () => {
		const bad: string[] = [];
		let перевірено = 0;
		/*
		 * Знімки фестивалів читаються зі зрізу в `static/`, а не з реєстру: вони
		 * переїхали туди 16 вересня разом із рештою подробиць сторінки, бо їхали
		 * в клієнтський бандл до кожного відвідувача (докблок `festivalDetails.ts`).
		 * Перевірка від цього не послабилася — джерело те саме, лише інший файл.
		 */
		const деталіФестивалів = JSON.parse(
			readFileSync(join('static', 'galaxy', 'festival-details.json'), 'utf8')
		) as Record<string, { photos?: string[] }>;

		const owners = [
			...PLAYS.map((p) => ({ id: p.id, photos: p.photos })),
			...GROUPS.map((g) => ({ id: g.slug, photos: g.photos })),
			...FESTIVALS.map((f) => ({ id: f.slug, photos: деталіФестивалів[f.slug]?.photos }))
		];
		for (const { id, photos } of owners)
			for (const photo of photos ?? []) {
				перевірено += 1;
				if (!existsSync(join('static', photo))) bad.push(`${id}: файлу ${photo} немає`);
				if (!(photo in LOCAL_IMAGE_SIZES)) bad.push(`${id}: ${photo} не має розміру в localImages.ts`);
			}
		expect(перевірено, 'жодного знімка — перевірка нічого не стверджує').toBeGreaterThan(0);
		expect(bad, `знімок без файлу або без розміру:\n  ${bad.join('\n  ')}`).toEqual([]);
	});

	/*
	 * Посилання на запис, яке не розпізнається, — це кнопка, якої не буде.
	 *
	 * `GraduateVideoButton` і `PlayRowVideoButton` малюють кнопку лише тоді, коли
	 * `parseVideoUrl` повернув відео; нерозпізнане посилання просто зникає, і
	 * той, хто його вписав, бачить ту саму сторінку без кнопки — без жодного
	 * сигналу, що саме не так. Тому розбір робиться тут, на збірці, і для запису
	 * вечора, і для запису кожного номера програми.
	 */
	it('кожне посилання на запис вечора чи номера розпізнається як відео', () => {
		const bad: string[] = [];
		let перевірено = 0;
		for (const play of PLAYS) {
			const links = [
				{ where: play.id, url: play.videoUrl },
				...(play.programme ?? []).map((item) => ({ where: `${play.id} › ${item.id}`, url: item.videoUrl })),
				// Записи-частини — третє місце, де посилання може зникнути без
				// сигналу. Див. `Play.videoParts`.
				...(play.videoParts ?? []).map((part) => ({ where: `${play.id} › ${part.label}`, url: part.url }))
			];
			for (const { where, url } of links) {
				if (!url) continue;
				перевірено += 1;
				if (!parseVideoUrl(url)) bad.push(`${where}: ${url}`);
			}
		}
		expect(перевірено, 'жодного запису — перевірка нічого не стверджує').toBeGreaterThan(0);
		expect(bad, `запис не розпізнається як відео:\n  ${bad.join('\n  ')}`).toEqual([]);
	});

	/*
	 * Підпис частини — єдине, що відрізняє її від сусідньої.
	 *
	 * Порожній підпис дає кнопку без назви: «Підкова на щастя» має чотири
	 * записи, і без підписів читач не має способу зрозуміти, який із них 22
	 * грудня. Однакові підписи — гірше: `{#each}` ключується по `url`, тож
	 * сторінка не впаде, а просто покаже «24 грудня» двічі й змовчить, що один
	 * із них насправді 25-го.
	 */
	it('у кожного запису-частини є свій підпис', () => {
		const bad: string[] = [];
		let перевірено = 0;
		for (const play of PLAYS) {
			const parts = play.videoParts ?? [];
			if (parts.length === 0) continue;
			перевірено += parts.length;
			for (const part of parts) {
				if (!part.label?.trim()) bad.push(`${play.id}: запис без підпису (${part.url})`);
			}
			const підписи = parts.map((p) => p.label?.trim());
			const повтори = підписи.filter((l, i) => підписи.indexOf(l) !== i);
			for (const l of new Set(повтори)) bad.push(`${play.id}: підпис «${l}» двічі`);
		}
		expect(перевірено, 'жодного запису-частини — перевірка нічого не стверджує').toBeGreaterThan(0);
		expect(bad, `кнопка без назви або дві однакові:\n  ${bad.join('\n  ')}`).toEqual([]);
	});

	it('кожен майстер у виставі існує в реєстрі майстрів', () => {
		const known = new Set((mastersIndex as MasterIndexEntry[]).map((m) => m.id));
		const bad: string[] = [];
		for (const p of PLAYS)
			for (const id of p.masters ?? []) if (!known.has(id)) bad.push(`${p.id} → ${id}`);
		expect(bad, `майстра немає:\n  ${bad.join('\n  ')}`).toEqual([]);
	});

	it('кожен ключ вистави в групі веде на наявний запис', () => {
		const bad: string[] = [];
		for (const group of GROUPS)
			for (const id of group.playIds) if (!getPlayById(id)) bad.push(`${group.slug} → ${id}`);
		expect(bad, `репертуар посилається в нікуди:\n  ${bad.join('\n  ')}`).toEqual([]);
	});

	/*
	 * Анкети лежать у `static/`, тож читаються з диска — як і в
	 * `graduates.test.ts`. Це єдине місце, де розрив «анкета → вистава» видно
	 * до того, як його побачить читач: у самій анкеті поруч із ключем лишається
	 * текст, і сторінка не впаде, а просто мовчатиме про зв'язок.
	 */
	it('кожен ключ вистави в анкеті веде на наявний запис', () => {
		const dir = join(process.cwd(), 'static/graduates/profiles');
		const bad: string[] = [];
		for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
			const profile = JSON.parse(readFileSync(join(dir, file), 'utf8')) as {
				plays?: { playId?: string }[];
			};
			for (const play of profile.plays ?? [])
				if (play.playId && !getPlayById(play.playId)) bad.push(`${file} → ${play.playId}`);
		}
		expect(bad, `анкета посилається в нікуди:\n  ${bad.join('\n  ')}`).toEqual([]);
	});

	/**
	 * ОСНОВА СЛАГА разом із роком не трапляється двічі, якщо групи однакові.
	 *
	 * ## Що це ловить, чого не ловить перевірка вище
	 *
	 * Перевірка «назва + рік + група» порівнює НАЗВУ, а її пишуть люди — і два
	 * записи однієї вистави легко мають різні назви. Заміряно 2026-08-31 на
	 * імпорті розкладів: сім вистав приїхали двічі, і другий примірник щоразу
	 * відрізнявся лише мовою назви й вставкою `-hr-<група>` у ключі:
	 *
	 *   dumaite-o-nas-2014            «Думайте про нас»   склад 2, гр. ROST-OK
	 *   dumaite-o-nas-hr-16-t-2014    «Думайте о нас»     склад 0
	 *
	 * Для тієї перевірки це дві різні події — назви ж різні. Для цієї — та сама,
	 * бо ОСНОВА ключа однакова. Слаг роблять із назви машинально, тож він
	 * переживає переклад і різнобій у написанні: саме тому він тут надійніший за
	 * назву.
	 *
	 * Ціна заміряна: 6 вистав у Тетяни Ісачкіної показували склад 0, а справжній
	 * склад висів на записі, якого в її репертуарі не було зовсім.
	 *
	 * ## Чому переліку винятків НЕМАЄ і не мусить бути
	 *
	 * Однакова основа при однаковому році буває законно: та сама назва, два
	 * покази двох груп. Але тоді в кожного запису СВОЯ `theatreGroup` — і це не
	 * послаблення, а те саме визначення події, що в перевірці вище. Заміряно на
	 * поточних даних: колізій дві, і обидві саме такі —
	 * `pokaz-etiudiv-2024` («Інтенсив-мол» проти «Інтенсив-ст») і
	 * `uryvky-z-klasyky-2015` («ГруФФиш» проти «4-РТЗ у Театрі на Чайній»).
	 * Тобто правило вкладається в дані без жодного поіменного дозволу, а отже й
	 * не стане пам'ятником.
	 *
	 * Запис із анкети групи в розкладі не має взагалі — тому дефект, з якого все
	 * почалося, під виняток не підпадає й червонітиме.
	 *
	 * ## Зворотний експеримент (AI-AGENT-PITFALLS-v9 § 1.1)
	 *
	 * Повернено приречений примірник `bylly-hr-8t-21-2015` («Билли +», без
	 * групи): перевірка червоніє й називає обидва ключі. Друга спроба — той самий
	 * запис, але з дописаною `theatreGroup`: зелено, бо це вже інша подія за
	 * визначенням проєкту.
	 */
	it('основа слага з роком не повторюється при однаковій групі', () => {
		/* Знімаємо рік, числовий дискримінатор і вставку `-hr-<група>`, яку
		 * додавав імпорт розкладів. Лишається основа, зроблена з назви. */
		const baseOf = (id: string): string => {
			const noDisc = id.replace(/-\d$/, '');
			const sched = /^(.*?)-hr-.*?-((?:19|20)\d\d)$/.exec(noDisc);
			if (sched) return `${sched[1]} · ${sched[2]}`;
			const plain = /^(.*)-((?:19|20)\d\d)$/.exec(noDisc);
			return plain ? `${plain[1]} · ${plain[2]}` : `${noDisc} · ?`;
		};

		const seen = new Map<string, typeof PLAYS>();
		for (const p of PLAYS) seen.set(baseOf(p.id), [...(seen.get(baseOf(p.id)) ?? []), p]);

		const bad: string[] = [];
		for (const [base, list] of seen) {
			if (list.length < 2) continue;
			const groups = list.map((p) => p.theatreGroup ?? null);
			if (groups.every((g) => g !== null) && new Set(groups).size === groups.length) continue;
			bad.push(
				`${base}\n    ${list
					.map((p) => `${p.id} «${p.title}» група: ${p.theatreGroup ?? '—'}`)
					.join('\n    ')}`
			);
		}
		expect(
			bad,
			'та сама вистава двома записами (основа ключа й рік збігаються, а групи — ні):\n  ' +
				bad.join('\n  ')
		).toEqual([]);
	});

	/*
	 * Двійники за НАЗВОЮ, а не за ключем.
	 *
	 * ## Чому попередньої перевірки не досить
	 *
	 * Перевірка вище дивиться на основу КЛЮЧА. Але той самий показ приходив у
	 * реєстр двічі — з репертуару майстра й із розкладу, — і назва в них
	 * написана по-різному: «Отрывки из «классики»» проти «Уривки з класики»,
	 * «Blondie» проти «Blondi», «Фейсбучик» проти «Фейс-бу-чік». Різні назви
	 * дають різні ключі, тож для тієї перевірки це два різних записи.
	 *
	 * Заміряно 2026-09-01, перед злиттям: 30 кластерів схожих назв в одному
	 * році, 31 надлишковий запис, і лише в одному кластері це справді два
	 * покази. Тобто перевірка, якої не було, пропустила тридцять випадків.
	 *
	 * ## Як міряється схожість
	 *
	 * Спершу назва зводиться до кістяка: геть лапки й знаки, геть сполучники,
	 * и/ы→і, е→є, ь/ъ геть, ґ→г, у→в, подвоєння в одну літеру, «із»→«з»,
	 * російські «отрывки/классики» до українських. Уже після цього — відстань
	 * Левенштейна.
	 *
	 * Порогів два, і другий не зайвий: відношення 0.9 не ловить КОРОТКИХ назв —
	 * «blondі» проти «blondіє» це 0.83, тобто двійник пройшов би. Тому ще й
	 * «відстань до двох літер».
	 *
	 * ## Чому перелік винятків, а не число
	 *
	 * Однакова назва в одному році буває й у двох РІЗНИХ показів: «Показ
	 * етюдів» 2024 грали два курси під номерами 57 і 58, а «Уривки з класики»
	 * 2015 — двома групами в різних закладах (ДТШ і училище). Число дозволених
	 * двійників нічого б не сказало про те, ЧОМУ вони дозволені, і наступний
	 * справжній двійник просто зайняв би вільне місце.
	 */
	const KNOWN_DISTINCT: readonly (readonly [string, string, string])[] = [
		[
			'uryvky-z-klasyky-2015',
			'uryvky-z-klasyky-2015-2',
			'два покази: ДТШ курсом «ГруФФиш» (номер 30) і училище курсом 4-РТЗ у Театрі на Чайній'
		],
		[
			'uryvky-z-klasyky-2015',
			'uryvky-z-klasyky-2015-3',
			'два покази: ДТШ курсом «ГруФФиш» (Ткач, номер 30) і ДТШ курсом 7Т-18 (Ісачкіна, 2 червня)'
		],
		[
			'uryvky-z-klasyky-2015-2',
			'uryvky-z-klasyky-2015-3',
			'два покази: училище курсом 4-РТЗ у Театрі на Чайній і ДТШ курсом 7Т-18 (Ісачкіна, 2 червня)'
		],
		[
			'uryvky-z-klasyky-2016',
			'uryvky-z-klasyky-2016-2',
			'два покази: ДТШ курсом «ТУ-154»/7Т-17 (номер 33, четверо майстрів) і ДТШ курсом 6Т-13 «Резонанс» (Ісачкіна) — програми не перетинаються'
		],
		[
			'uryvky-z-klasyky-2025',
			'uryvky-z-klasyky-2025-feieriia',
			'два покази: ДТШ курсом «ХлопаФФки» (Ткач) і ДТШ курсом «Феєричний квартал!» (Риськіна)'
		],
		[
			'pokaz-etiudiv-2024',
			'pokaz-etiudiv-2024-2',
			'два курси, номери показу 57 і 58 — саме той випадок, від якого застерігає докблок plays.ts'
		],
		[
			'alisa-v-zadzerkali-2024',
			'alisa-v-zadzerkalli-2024',
			'відкрите питання DATA-QUESTIONS 3.10: один показ трьома написаннями чи різні'
		],
		[
			'zahubleni-2024',
			'zahubleni-u-2024',
			'відкрите питання DATA-QUESTIONS 3.6: як повністю звучить назва'
		],
		[
			'etiudy-2013',
			'e-t-iu-d-y-2013',
			'відкрите питання DATA-QUESTIONS 3.15: «Етюди» й «Е. Т. Ю. Д. И.» — один показ чи два'
		]
	];

	function titleSkeleton(title: string): string {
		let s = title.toLowerCase();
		for (const q of ['«', '»', '"', '’', '‘', "'"]) s = s.split(q).join('');
		s = ` ${s.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()} `;
		for (const w of [' та ', ' і ', ' и ', ' the ', ' a ']) s = s.split(w).join(' ');
		const folds: readonly [string, string][] = [
			['ы', 'і'], ['и', 'і'], ['е', 'є'], ['ъ', ''], ['ь', ''], ['ґ', 'г'], ['у', 'в'],
			['отрывкі', 'урівкі'], ['классікі', 'класікі'], ['із', 'з'], ['вз', 'з']
		];
		for (const [from, to] of folds) s = s.split(from).join(to);
		return s.replace(/(.)\1+/gu, '$1').replace(/\s+/g, '');
	}

	function distance(a: string, b: string): number {
		if (a === b) return 0;
		if (!a || !b) return Math.max(a.length, b.length);
		let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
		for (let i = 1; i <= a.length; i++) {
			const row = [i];
			for (let j = 1; j <= b.length; j++) {
				row.push(
					Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
				);
			}
			prev = row;
		}
		return prev[b.length];
	}

	function sameEvent(a: string, b: string): boolean {
		const d = distance(a, b);
		const longest = Math.max(a.length, b.length);
		return d === 0 || d <= 2 || (longest > 0 && 1 - d / longest >= 0.9);
	}

	it('немає двох записів про той самий показ (§ схожа назва в одному році)', () => {
		const allowed = new Set(KNOWN_DISTINCT.map(([a, b]) => [a, b].sort().join('|')));
		const byYear = new Map<number, typeof PLAYS[number][]>();
		for (const play of PLAYS) {
			const list = byYear.get(play.year) ?? [];
			list.push(play);
			byYear.set(play.year, list);
		}

		const bad: string[] = [];
		for (const [year, list] of byYear) {
			for (let i = 0; i < list.length; i++) {
				for (let j = i + 1; j < list.length; j++) {
					const a = list[i];
					const b = list[j];
					if (!sameEvent(titleSkeleton(a.title), titleSkeleton(b.title))) continue;
					if (allowed.has([a.id, b.id].sort().join('|'))) continue;
					bad.push(
						`${year}: ${a.id} «${a.title}» і ${b.id} «${b.title}»` +
							`\n    номери показу: ${a.number ?? '—'} / ${b.number ?? '—'}` +
							`\n    курси: ${a.theatreGroup ?? '—'} / ${b.theatreGroup ?? '—'}`
					);
				}
			}
		}
		expect(
			bad,
			'схожі назви в одному році — або той самий показ двома записами (тоді злити й додати' +
				' редирект у RENAMED_PLAY_IDS), або два різних (тоді додати в KNOWN_DISTINCT із' +
				` причиною):\n  ${bad.join('\n  ')}`
		).toEqual([]);
	});

	it('перевірка схожості жива: ловить саме те, через що наросли двійники', () => {
		/*
		 * Зворотний експеримент (AI-AGENT-PITFALLS-v9 § 1.1): пари, що справді
		 * лежали в реєстрі двома записами до 2026-09-01.
		 */
		const були: readonly [string, string][] = [
			['«Отрывки из «классики»»', '«Уривки з класики»'],
			['«Blondie»', '«Blondi»'],
			['«Фейсбучик»', '«Фейс-бу-чік»'],
			['«Все літо в один день»', '«Усе літо в один день»'],
			['«Нікому не потрібні»', '«Нікому непотрібні»'],
			['«Балаганчик братів Ґрімм»', '«Балаганчик Братів Грим»'],
			['«Тень»', '«Тінь»']
		];
		for (const [a, b] of були) {
			expect(
				sameEvent(titleSkeleton(a), titleSkeleton(b)),
				`${a} і ${b} мусять зійтися як одна назва`
			).toBe(true);
		}

		/* А різні назви — не мусять. */
		const різні: readonly [string, string][] = [
			['«Уривки з класики»', '«Показ етюдів»'],
			['«Аліса в Задзеркалі»', '«Аліса в країні див»'],
			['«Мина Мазайло»', '«Мина Мазайло-NEW»']
		];
		for (const [a, b] of різні) {
			expect(
				sameEvent(titleSkeleton(a), titleSkeleton(b)),
				`${a} і ${b} — різні назви, вони не мусять зійтися`
			).toBe(false);
		}
	});

	/*
	 * У ОСНОВІ складу не буває тих, хто вже випустився.
	 *
	 * ## Що саме поламалося
	 *
	 * У джерелі «ФФ ПОКАЗИ» осередок «Учасники» часто містить лише «+Ім'я» —
	 * це означає «склад курсу плюс ці». Склад курсу тоді успадковується з
	 * попереднього рядка того самого курсу. Колишній розбір успадковував його
	 * НАВМАННЯ: у «Уривках з драматургії 20 століття» 2012 року він переніс
	 * Анісію Стасевич і Лілію Гальосу, які випустилися 2011-го, а Аліну Чернобай
	 * і Анастасію Іванес, які ще вчилися, — не переніс.
	 *
	 * Заміряно перед виправленням: 23 імені в основах показів належали людям, що
	 * випустилися раніше. Із них 15 — законні (див. нижче), а 8 були саме такою
	 * помилкою успадкування, у чотирьох показах.
	 *
	 * ## Чому це правило, а не здогад
	 *
	 * Основа складу — це КУРС, тобто ті, хто вчиться. Випускник у виставі буває
	 * часто (Алік Запольнов випустився 2012-го й грав до 2015-го), але він
	 * приходить ДОДАТКОВО — і в джерелі стоїть саме зі знаком «+». Тому
	 * `extraParticipants` це правило не перевіряє взагалі: там випускник —
	 * норма, і заміряно шість таких.
	 *
	 * ## Кого правило не стосується
	 *
	 * Театр випускників і «Молодіжний театр «Тітри»» — трупи, де ВСІ за
	 * визначенням випустилися. Це не виняток зі списку, а інша природа колективу,
	 * тож перевіряється за назвою.
	 *
	 * З ТІЄЇ САМОЇ ПРИЧИНИ — «Посвята в Мистецтво» (`kind: 'posviata'`). Її для
	 * учнів готують випускники, і в титрах поруч із кожним іменем стоїть рік
	 * випуску: «Енеїда» 2022 — випуски 2005, 2012, 2018, 2018, 2020 і 2022.
	 * Тобто «випустився раніше за показ» тут не помилка успадкування, а сам
	 * задум заходу, і саме він робить основу складу основою: ніякого курсу, поверх
	 * якого хтось «прийшов додатково», у Посвяти немає.
	 */
	const ALUMNI_TROUPES = ['театр випускників', 'молодіжний театр'] as const;

	function isAlumniTroupe(theatreGroup: string | undefined): boolean {
		const g = (theatreGroup ?? '').toLowerCase();
		return ALUMNI_TROUPES.some((name) => g.includes(name));
	}

	it('в основі складу немає тих, хто випустився до цього показу', () => {
		const match = createNameMatcher(GRADUATES);
		const bad: string[] = [];
		for (const play of PLAYS) {
			if (isAlumniTroupe(play.theatreGroup) || play.kind === 'posviata') continue;
			for (const raw of play.participants ?? []) {
				const graduate = match(raw);
				const year = graduate?.graduationYear;
				if (!year || year >= play.year) continue;
				bad.push(
					`${play.id} (${play.year}, ${play.theatreGroup ?? 'курс не вказано'}): ` +
						`${raw} — випуск ${year}`
				);
			}
		}
		expect(
			bad,
			'у ОСНОВІ складу стоїть той, хто вже випустився. Якщо він справді грав — ' +
				'його місце в `extraParticipants` («прийшов додатково», знак «+» у джерелі); ' +
				'якщо це успадкування навмання — прибрати:' + bad.map((b) => `\n  ${b}`).join('')
		).toEqual([]);
	});

	it('роль у `participantRoles` належить імені зі складу', () => {
		const bad = PLAYS.flatMap((play) => {
			const names = new Set([...(play.participants ?? []), ...(play.extraParticipants ?? [])]);
			return Object.keys(play.participantRoles ?? {})
				.filter((name) => !names.has(name))
				.map((name) => `${play.id}: ${name}`);
		});
		expect(bad, 'ключ мусить дослівно збігатися з іменем у складі, інакше роль не покажеться').toEqual([]);
	});

	it('склади покривають `participants` — кожен рівно в одному', () => {
		for (const play of PLAYS) {
			if (!play.lineups) continue;
			const inLineups = play.lineups.flatMap((lineup) => lineup.members);
			expect([...inLineups].sort(), play.id).toEqual([...(play.participants ?? [])].sort());
		}
	});

	it('примітка не повторює склад — він живе в «Хто грав»', () => {
		const bad = PLAYS.filter((play) => {
			const cast = [...(play.participants ?? []), ...(play.extraParticipants ?? [])];
			return cast.filter((name) => play.note?.includes(name)).length >= 3;
		}).map((play) => play.id);
		expect(bad, 'імена й ролі переносяться в картки (participantRoles, lineups), а не в абзац').toEqual([]);
	});

	it('у новорічного показу в назві рік свята, а в `year` — грудень перед ним', () => {
		const bad = PLAYS.filter(
			(play) => play.kind === 'new-year' && !play.title.endsWith(`, ${play.year + 1} рік`)
		).map((play) => `${play.id}: ${play.year} ${play.title}`);
		expect(bad).toEqual([]);
	});

	it('перевірка жива: випускники в «прийшли додатково» правилом не чіпаються', () => {
		/*
		 * Зворотний бік того самого правила. Якби перевірка дивилася на обидва
		 * поля, вона червоніла б на шести законних записах — і її вимкнули б.
		 */
		const match = createNameMatcher(GRADUATES);
		let випускниківДодатково = 0;
		for (const play of PLAYS) {
			for (const raw of play.extraParticipants ?? []) {
				const year = match(raw)?.graduationYear;
				if (year && year < play.year) випускниківДодатково += 1;
			}
		}
		expect(
			випускниківДодатково,
			'жодного випускника в «прийшли додатково» — перевірка вище нічого не боронить'
		).toBeGreaterThan(0);
	});

	/*
	 * Уривок не буває окремою виставою.
	 *
	 * ## Чому попередніх перевірок не досить
	 *
	 * Гейт двійників дивиться на СХОЖІ назви в одному році. Але уривок має назву
	 * НЕ схожу на вечір: «Гріх» проти «Уривки з драматургії 20 століття». Для
	 * нього це різні вистави, і він мовчав.
	 *
	 * А розбір, яким уривки згортали, шукав двокрапку в назві («Уривки з
	 * класики: Незнайома») — і не бачив тих, де її немає. Саме так «Гріх» 2012
	 * року лишився окремою сторінкою з одним учасником, хоч той самий твір
	 * стоїть у програмі вечора, куди той учасник теж записаний.
	 *
	 * ## Що перевіряється
	 *
	 * Назва вистави не повинна збігатися з НОМЕРОМ ПРОГРАМИ іншої вистави того
	 * самого року. Порівнюється твір у лапках: у програмі він записаний з
	 * автором («В. Винниченко «Гріх»»), у назві — сам («Гріх»).
	 *
	 * ## Чому перелік творів має бути саме ПЕРЕЛІКОМ
	 *
	 * У «Тварин та птахів» 2022 поле `author` містить одне слово «Етюди» — це
	 * жанр, а не програма. Без цієї умови гейт оголосив би показ етюдів курсу
	 * 1Т-3 уривком показу курсу 3Т-6: різні курси, різні майстри, той самий
	 * жанр. Тому враховується або справжня `programme`, або `author`, у якому
	 * НЕ менше двох творів у лапках.
	 */
	function worksOf(play: (typeof PLAYS)[number]): string[] {
		if (play.programme?.length) return play.programme.map((item) => item.title);
		const author = play.author ?? '';
		const parts = author
			.split(/(?<=»),\s*/)
			.map((s) => s.trim())
			.filter(Boolean);
		return parts.length > 1 && parts.every((p) => p.includes('«')) ? parts : [];
	}

	function workCore(title: string): string {
		const quoted = /«([^»]+)»/.exec(title);
		return (quoted ? quoted[1] : title).trim().toLowerCase();
	}

	it('назва вистави не збігається з номером програми іншої вистави того ж року', () => {
		const byYear = new Map<number, typeof PLAYS[number][]>();
		for (const play of PLAYS) {
			const list = byYear.get(play.year) ?? [];
			list.push(play);
			byYear.set(play.year, list);
		}

		const bad: string[] = [];
		for (const [, list] of byYear) {
			for (const play of list) {
				const mine = workCore(play.title);
				if (!mine) continue;
				for (const evening of list) {
					if (evening.id === play.id) continue;
					const works = worksOf(evening).map(workCore);
					if (!works.includes(mine)) continue;
					bad.push(
						`${play.id} «${play.title}» — це номер програми ${evening.id} «${evening.title}»`
					);
				}
			}
		}
		expect(
			bad,
			'уривок став окремою виставою. Згорнути у вечір: додати номер у `programme`,' +
				' у рядку анкети замінити `playId` на вечір і дописати `item`, а стару адресу' +
				' в `RENAMED_PLAY_IDS`:' + bad.map((b) => `\n  ${b}`).join('')
		).toEqual([]);
	});

	/*
	 * Працівник школи в складі показу (`Play.staff`) тримається на двох ключах, і
	 * обидва — чужі: `id` веде в реєстр працівників, `roles[].item` — у програму
	 * цього ж вечора. Порвати можна тихо: завантажувач сторінки відкидає запис
	 * без відповідника в реєстрі мовчки (інакше сторінка малювала б картку без
	 * імені), а роль, що вказує на неіснуючий номер, просто ніколи не потрапить
	 * під фільтр. У жодному з двох випадків читач не побачить помилки — він
	 * побачить, що людини в складі немає.
	 *
	 * Заміряно на трьох дефектах: `id: 'natalia-dombrovsk'`, `item: 'zaruchini'`
	 * і другий запис на ту саму людину — кожен названий окремим рядком.
	 */
	it('склад показу з працівників школи веде на наявні записи й номери', () => {
		const known = new Set((mastersIndex as MasterIndexEntry[]).map((m) => m.id));
		const bad: string[] = [];
		let перевірено = 0;

		for (const play of PLAYS) {
			const seen = new Set<string>();
			const номери = new Set((play.programme ?? []).map((item) => item.id));
			for (const entry of play.staff ?? []) {
				перевірено += 1;
				if (!known.has(entry.id)) bad.push(`${play.id}: працівника «${entry.id}» немає в реєстрі`);
				if (seen.has(entry.id)) bad.push(`${play.id}: працівник «${entry.id}» записаний двічі`);
				seen.add(entry.id);
				if (entry.roles.length === 0)
					bad.push(`${play.id}: у «${entry.id}» немає жодної ролі — тоді він належить у masters`);
				for (const { item, role } of entry.roles) {
					if (номери.size > 0 && !номери.has(item))
						bad.push(`${play.id}: «${entry.id}» має роль у номері «${item}», якого в програмі немає`);
					if (!role.trim()) bad.push(`${play.id}: у «${entry.id}» порожня роль у «${item}»`);
				}
			}
		}

		expect(перевірено, 'жодного працівника в складах показів — перевірка нічого не стверджує').toBeGreaterThan(0);
		expect(bad, 'склад показу розійшовся з реєстрами:' + bad.map((b) => `\n  ${b}`).join('')).toEqual([]);
	});

	it('`playsByIds` віддає найновіші згори й мовчки минає невідомі ключі', () => {
		const known = PLAYS.slice(0, 3).map((p) => p.id);
		const out = playsByIds([...known, 'takoi-vystavy-nemaie-1999']);
		expect(out).toHaveLength(known.length);
		for (let i = 1; i < out.length; i++) expect(out[i - 1].year).toBeGreaterThanOrEqual(out[i].year);
	});
});

/**
 * Заходи школи — «Посвята в Мистецтво» й «Новий рік» (`Play.kind`).
 *
 * ## Чому це взагалі стережеться
 *
 * `kind` типізовано як `PlayKind | (string & {})`, і не з примхи: літеральний
 * союз не виводиться з JSON через `satisfies` — розбір у докблоці
 * `PlayKindProp`. Ціна цього послаблення в тому, що описка `posvyata` СКОМПІЛЮЄТЬСЯ
 * й не впаде ніде: запис просто не потрапить ні в «Посвяту», ні в «Новий рік»,
 * ні у «Вистави курсів», і сторінка мовчки його не покаже. Тут це видно до
 * коміту.
 *
 * ## Головне твердження — про репертуар
 *
 * Посвяту готують випускники різних років і груп, тож до репертуару жодного
 * курсу вона не належить. Це не оформлення: `eneida-2022` лежала в `playIds`
 * групи «Шевчужки», а `teatralnie-korolevstvo-2013` — у «Карандашів», і сторінки
 * обох груп показували захід серед своїх вистав. Рядки прибрано, але прийти
 * назад вони можуть тим самим шляхом, яким прийшли, — черговим імпортом
 * розкладу.
 *
 * ## Зворотний експеримент (AI-AGENT-PITFALLS-v9 § 1.1)
 *
 * Проведено: `kind` змінено на `posvyata` — впала перевірка різновиду й назвала
 * запис; `posviata-2022` дописано в `playIds` групи «Шевчужки» — впала перевірка
 * репертуару й назвала обидві сторони.
 */
describe('заходи школи', () => {
	const ВИДИ = ['posviata', 'new-year'] as const;
	const заходи = PLAYS.filter((p) => p.kind);

	it('перевірка жива: заходи в реєстрі є', () => {
		expect(заходи.length, 'жодного запису з `kind` — перевіряти нема що').toBeGreaterThan(0);
	});

	it('різновид — рівно один зі відомих', () => {
		const bad = заходи
			.filter((p) => !(ВИДИ as readonly string[]).includes(p.kind as string))
			.map((p) => `${p.id}: kind «${p.kind}»`);
		expect(
			bad,
			`невідомий різновид — запис не потрапить ні в один розділ сторінки ` +
				`(відомі: ${ВИДИ.join(', ')}):\n  ${bad.join('\n  ')}`
		).toEqual([]);
	});

	it('«Посвята» не числиться в репертуарі жодної групи', () => {
		const посвяти = new Set(заходи.filter((p) => p.kind === 'posviata').map((p) => p.id));
		const bad: string[] = [];
		for (const group of GROUPS) {
			const свої = [...group.playIds, ...(group.parts ?? []).flatMap((part) => part.playIds)];
			for (const id of свої) if (посвяти.has(id)) bad.push(`${group.slug} → ${id}`);
		}
		expect(
			bad,
			'Посвяту готують випускники різних років і груп — курс її не ставив:\n  ' + bad.join('\n  ')
		).toEqual([]);
	});

	/*
	 * Рік без заготовки — це 404 там, де людина його шукає.
	 *
	 * Заходи щорічні, тож перелік мусить бути суцільним: діра означає або
	 * видалений запис, або пропущений при заповненні рік. Межі перевірка бере з
	 * самого реєстру, а не з констант, — інакше кожен новий рік вимагав би
	 * правки ще й тут.
	 */
	it('роки заходів ідуть без пропусків', () => {
		const bad: string[] = [];
		for (const вид of ВИДИ) {
			const роки = [...new Set(заходи.filter((p) => p.kind === вид).map((p) => p.year))].sort();
			if (роки.length === 0) continue;
			const пропуски = [];
			for (let y = роки[0]; y <= роки[роки.length - 1]; y += 1) {
				if (!роки.includes(y)) пропуски.push(y);
			}
			if (пропуски.length > 0) bad.push(`${вид}: немає ${пропуски.join(', ')}`);
		}
		expect(bad, `рік без заготовки — сторінка, якої немає:\n  ${bad.join('\n  ')}`).toEqual([]);
	});
});

/** Усі джерела застосунку, крім перевірок. */
function джерела(dir = 'src'): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = `${dir}/${entry.name}`;
		if (entry.isDirectory()) return джерела(path);
		return /\.(ts|svelte)$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : [];
	});
}

/** Навіщо реєстр має два вигляди — у докблоці `data/plays.ts`. */
describe('зріз вистав для бандла', () => {
	it('відповідає реєстру — інакше `npm run build:play-core`', () => {
		const записаний = readFileSync(join(process.cwd(), ЦІЛЬ), 'utf8').replaceAll('\r\n', '\n');
		expect(записаний).toBe(зібрати());
	});

	it('повний реєстр імпортує лише `plays.server.ts`', () => {
		const імпорт = /from\s+['"][^'"]*plays\.data\.json['"]|import\(\s*['"][^'"]*plays\.data\.json/;
		const хто = джерела().filter((path) => імпорт.test(readFileSync(path, 'utf8')));
		expect(хто).toEqual(['src/lib/data/plays.server.ts']);
	});
});
