import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Хеш інлайн-скрипта теми обчислюється з app.html під час збірки, а не
// вписується руками: вписаний хеш розходиться з файлом при першому ж
// редагуванні, і скрипт після цього блокується мовчки.
//
// Раніше тут стояло, що dev-сервер CSP не застосовує. Це неправда — політика
// діє і в `vite dev`, порушення видно в консолі браузера. Помилку помітно не
// тому, що її нема де побачити, а тому, що заблокований ресурс нічого не
// ламає візуально: сторінка малюється, просто щось тихо не працює.
//
// ## `\r` ОБОВ'ЯЗКОВО прибирається перед хешуванням
//
// Браузер хешує НЕ байти файлу, а текстовий вузол скрипта після розбору HTML, а
// розбір нормалізує `\r\n` у `\n` (HTML Standard, «preprocessing the input
// stream»). Тому на машині, де `src/app.html` лежить із CRLF (Windows +
// `core.autocrlf`), хеш із файлу й хеш браузера РІЗНІ — заміряно 2026-08-23:
//   CRLF → sha256-gZ7ZVRfzFfd5h4FQkuj8N8PLpGEHXZsQmbA0Xk4TmBM=  (ішло в CSP)
//   LF   → sha256-go+B8c0R7F7waorBzlHweJGjRFwYXYU6BXDgSoH7a38=  (вимагав браузер)
//
// Наслідок був не косметичний: блокувався ВЕСЬ скрипт першого кадру, тобто
// разом із ним `data-splash` (заставка-куліси не вмикалася — лишався суцільний
// жовтий фон), анти-FOUC тема і клас смуги прокрутки. Симптом у консолі є, але
// сторінка при цьому малюється, тож дефект жив непоміченим.
//
// На Linux (CI, продакшн) файл із LF, хеші збігалися, і саме тому E2E-перевірка
// `e2e/csp.spec.ts` була зелена там, де дефекту немає, і не запускалася там, де
// він є. Інваріант `src/csp-hash.test.ts` тепер ловить це в юніт-прогоні.
function inlineThemeScript() {
	const html = readFileSync('src/app.html', 'utf8');
	const open = '<script>';
	const close = '</' + 'script>';
	const start = html.indexOf(open);
	const end = html.indexOf(close, start);
	if (start < 0 || end < 0) {
		throw new Error('app.html: інлайн-скрипт теми не знайдено — CSP заблокує його мовчки');
	}
	return html.slice(start + open.length, end).replace(/\r\n/g, '\n');
}

/**
 * Приведення типу тут не косметика, а наслідок того, що цей файл ДОСІ не
 * перевірявся типами: `svelte-check` дивиться на `src/`, а імпортували конфіг
 * лише `scripts/` та `e2e/`, які в перевірку не входять. Щойно його зажадав
 * інваріант із `src/` (`beta-checklist.test.ts`), виявилося сім невідповідностей
 * — усі латентні й усі саме такого роду: SvelteKit чекає літеральні типи
 * (`sha256-${string}`, `/${string}`), а тут стояв широкий `string`.
 *
 * @type {`sha256-${string}`}
 */
const themeScriptHash = `sha256-${createHash('sha256').update(inlineThemeScript()).digest('base64')}`;

/**
 * Публічні сторінки — джерело для `prerender.entries` обох мов.
 *
 * Тримається окремою константою, бо `scripts/generate-sitemap.ts` перевіряє цей
 * самий перелік проти реального `build/`: адреса, якої не існує, валить збірку.
 * Раніше в списку роками жила неіснуюча '/test' і
 * '/projects/spring-Odesa-theatre' із великою «O» — остання збиралася лише тому,
 * що Windows не розрізняє регістр.
 */
const PUBLIC_ENTRIES = [
	'/',
	'/about',
	'/history',
	'/contacts',
	'/admission',
	'/documents',
	'/documents/statute',
	'/news',
	'/projects',
	'/departments/theatre',
	'/departments/aesthetic',
	'/departments/music',
	'/departments/art',
	'/residents/adults',
	'/residents/kids',
	'/residents/graduates',
	'/projects/teatr-pro',
	'/projects/festival',
	'/projects/galaxy-graduates',
	'/projects/creativity-planet',
	// Навчальний календар — одна сторінка на всі роки: рік і фон у параметрах
	// адреси (`data/calendarView.ts`), тож окремих адрес для років немає.
	'/calendar',
	// Цифрові афіші школи та набір до студій.
	'/posters',
	// Веб-сторінка 30-річчя школи, святкових заходів та благодійного збору для ЗСУ.
	'/anniversary-30',
	// Дві адреси, які існують заради ПРЕВ'Ю в месенджері: посилання на
	// оголошення й на анкету роздають руками, а `?update=open` / `?form=open`
	// власного підпису мати не можуть — query-рядок у мета-теги не потрапляє.
	// Тут вони обов'язкові: prerender знаходить сторінки за ПОСИЛАННЯМИ, а на
	// ці двоє з сайту нічого не веде (їх роздають зовні). Заміряно: без цих
	// рядків у `build/` не з'явилося жодного з чотирьох файлів (дві сторінки
	// × дві мови), хоч dev-сервер їх віддавав.
	'/projects/galaxy-graduates/update',
	'/projects/galaxy-graduates/form',
	'/projects/creativity-planet/form',
	// 2026-09-08: адреса помилкового запису Анастасії Ніколаєвої. Вона побувала
	// в `main`, тобто й у `sitemap.xml`, і тепер веде на сторінку викладачки в
	// «Дорослих мешканцях» — розбір у `config/renamedAddresses.ts`
	// (`GRADUATE_MOVED_TO_ADULT`).
	'/projects/galaxy-graduates/anastasiia-nikolaieva',
	// Новина, яка живе в коді. Тут вона обов'язкова з ДВОХ причин, і кожну
	// заміряно на цій самій новині:
	//
	//   1. `entries()` у `news/[id]/+page.ts` дає лише українську адресу —
	//      англійська (`/en/news/…`) народжується з цього переліку, бо мовний
	//      префікс у цьому проєкті робить хук `reroute`, а не маршрут. Без
	//      рядка в `build/` був `news/2026-09-04/`, а `en/news/2026-09-04/` не
	//      було, і мапа сайту показала 1484 українські проти 1365 англійських.
	//   2. Той самий висновок, що вже записаний нижче для адрес-прев'ю:
	//      prerender шукає сторінки за ПОСИЛАННЯМИ, а на чернетку з переліку
	//      новин нічого не веде — тобто без цього рядка її не збирала б і
	//      українська гілка, щойно новина перестане бути єдиною.
	'/news/2026-year-30th-season-18-students',
	// Друга новина в коді — і саме той випадок, який передбачає пункт 2 вище:
	// новина перестала бути єдиною, і без цього рядка англійської сторінки в
	// `build/` не з'являлося (заміряно: `news/30th-season-opened-2026/` був,
	// `en/news/30th-season-opened-2026/` — ні, мапа сайту 1543 проти 1424).
	'/news/30th-season-opened-2026',
	// Третя новина в коді — рядок потрібен із тієї самої причини, що й у двох
	// попередніх: англійське дзеркало народжується з ЦЬОГО переліку, а не з
	// `entries()` маршруту.
	'/news/alumni-awards-venice-dziga-2026',
	'/news/dedication-to-art-2022',
	'/news/dedication-to-art-2024',
	'/news/intensive-class-2025',
	'/news/dedication-to-art-2025',
	'/news/thoughts-aloud-play-2025',
	'/news/29th-birthday-2025',
	'/news/prosvita-120-performance-2025',
	'/news/charity-new-year-play-2025',
	'/news/alumni-concert-2026',
	'/news/lesya-ukrainka-155-2026',
	'/news/li-te-ra-studio-2026',
	'/news/art-supports-army-2026',
	'/news/teatr-pro-2026-results',
	'/news/art-like-fest-triumph-2026',
	'/news/dance-studio-enrollment-2026',
	'/news/30-years-digest-2026',
	'/projects/anniversary-digest',
	/* Перенесені новини дописує `npm run news:from-firestore`. */
	// Стара адреса тієї самої новини: сторінка перенаправлення. Розбір — у
	// `src/lib/config/newsAliases.ts`.
	'/news/30-y-sezon-i-17-studentiv-2026',
	'/projects/photo-archive',
	'/projects/spring-odesa-theatre',
	'/projects/support-production',
	'/projects/stage-speech',
	'/projects/stage-speech/hexameter',
	'/projects/stage-speech/yarmarok',
	'/projects/stage-speech/diction-norm',
	'/projects/stage-speech/skoromovky',
	'/projects/stage-speech/cumulative-tales',
	'/projects/stage-speech/voice-power',
	'/projects/stage-speech/rhythm-trainer',
	'/projects/brandbook',
	'/projects/tkach-perekladach',
	'/projects/UArt',
	'/fest-odesa-teatr-pro',
	'/fest-odessa-teatr-pro',
	/*
	 * Стандартні адреси випускників, чия сторінка живе на особистій.
	 *
	 * `alik-zapolnov` ніколи не існувала, але її очікують: у решти 506
	 * випускників адреса саме така. Перелік ГЕНЕРУЄТЬСЯ
	 * (`npm run build:address-aliases`) — тут він повторений із тієї ж причини,
	 * що й нижче: конфіг збірки не читає TypeScript. Збіг тримає
	 * `src/address-aliases.test.ts`.
	 */
	'/projects/galaxy-graduates/albina-abuladze',
	'/projects/galaxy-graduates/alik-zapolnov',
	'/projects/galaxy-graduates/bohdana-dymchenko',
	'/projects/galaxy-graduates/danylo-olenin',
	'/projects/galaxy-graduates/daria-dovhan',
	'/projects/galaxy-graduates/daria-sonhorova',
	'/projects/galaxy-graduates/diana-domanska',
	'/projects/galaxy-graduates/daria-yanovska',
	'/projects/galaxy-graduates/erika-chichasova',
	'/projects/galaxy-graduates/halaida-oleksandra',
	'/projects/galaxy-graduates/ivan-pitel',
	'/projects/galaxy-graduates/karyna-kaminieva',
	'/projects/galaxy-graduates/kateryna-kolomiets',
	'/projects/galaxy-graduates/kateryna-nesterenko',
	'/projects/galaxy-graduates/khrystia-oslavska',
	'/projects/galaxy-graduates/kira-liubynska',
	'/projects/galaxy-graduates/liora-kazatsker',
	'/projects/galaxy-graduates/liubov-prepodobna',
	'/projects/galaxy-graduates/marharet-tsypynska',
	'/projects/galaxy-graduates/marharyta-zhovnenko',
	'/projects/galaxy-graduates/yeva-horokhova',
	'/projects/galaxy-graduates/mariia-kulish',
	'/projects/galaxy-graduates/mariia-mandriesk',
	'/projects/galaxy-graduates/nikol-onyshchenko',
	'/projects/galaxy-graduates/oleksandra-karachevska',
	'/projects/galaxy-graduates/olena-machtakova',
	'/projects/galaxy-graduates/sofiia-skuratovych',
	'/projects/galaxy-graduates/sofiya-rudenko',
	'/projects/galaxy-graduates/valeriia-babenko',
	'/projects/galaxy-graduates/valeriia-burian',
	'/projects/galaxy-graduates/vitalina-larionova',
	'/projects/galaxy-graduates/yan-slobodeniuk',
	'/projects/galaxy-graduates/yelyzaveta-maliuzhenko',
	/*
	 * Старі адреси перейменованих сторінок — заглушки з `meta refresh`.
	 *
	 * Тут вони потрібні заради АНГЛІЙСЬКОГО дзеркала: `entries()` маршруту дає
	 * лише адресу без префікса, бо мову в шляху робить хук `reroute`. Заміряно на
	 * сторінках майстрів — англійських у `build/` лише 29 зі 118: решта
	 * зʼявляється обходом посилань, а на стару адресу не веде нічого.
	 *
	 * Перелік повторений тут удруге: конфіг збірки не читає TypeScript, тож
	 * імпортувати `config/renamedAddresses.ts` нема як — так само, як із
	 * `HIDDEN_ENTRIES` нижче. Збіг двох написань тримає
	 * `src/renamed-addresses.test.ts`.
	 */
	/* Розділ переїхав: `/experts/` → `/masters/`. Чому саме так — у докблоці
	   `config/renamedAddresses.ts` біля цього ж переліку. */
	'/projects/galaxy-graduates/experts/a-seitablaiev',
	'/projects/galaxy-graduates/experts/anatolii-lobanov',
	'/projects/galaxy-graduates/experts/bohdan-strutynskyi',
	'/projects/galaxy-graduates/experts/d-rybalevskyi',
	'/projects/galaxy-graduates/experts/dmytro-bohomazov',
	'/projects/galaxy-graduates/experts/dmytro-naumets',
	'/projects/galaxy-graduates/experts/dmytro-zakhozhenko',
	'/projects/galaxy-graduates/experts/i-uryvskyi',
	'/projects/galaxy-graduates/experts/l-popov',
	'/projects/galaxy-graduates/experts/larysa-semyrozumenko',
	'/projects/galaxy-graduates/experts/liena-liahushonkova',
	'/projects/galaxy-graduates/experts/liliia-koltyrina',
	'/projects/galaxy-graduates/experts/maryna-bryl',
	'/projects/galaxy-graduates/experts/maryna-tatarenko',
	'/projects/galaxy-graduates/experts/nadiia-aliunova',
	'/projects/galaxy-graduates/experts/nataliia-tsymbal',
	'/projects/galaxy-graduates/experts/nina-husakova',
	'/projects/galaxy-graduates/experts/o-kravchuk',
	'/projects/galaxy-graduates/experts/o-pecherytsia',
	'/projects/galaxy-graduates/experts/o-zamiatin',
	'/projects/galaxy-graduates/experts/oksana-stetsenko',
	'/projects/galaxy-graduates/experts/oleh-drach',
	'/projects/galaxy-graduates/experts/oleksandra-samokhvalova',
	'/projects/galaxy-graduates/experts/olena-basha',
	'/projects/galaxy-graduates/experts/serhii-kalantai',
	'/projects/galaxy-graduates/experts/stanislav-moiseiev',
	'/projects/galaxy-graduates/experts/stanislav-zhyrkov',
	'/projects/galaxy-graduates/experts/t-hubrii',
	'/projects/galaxy-graduates/experts/t-silchenko',
	'/projects/galaxy-graduates/experts/tamara-antropova',
	'/projects/galaxy-graduates/experts/tetiana-poliak',
	'/projects/galaxy-graduates/experts/v-dovzhenko',
	'/projects/galaxy-graduates/experts/valerii-huivin',
	'/projects/galaxy-graduates/experts/volodymyr-sahan',
	'/projects/galaxy-graduates/experts/volodymyr-yermolaiev',
	'/projects/galaxy-graduates/experts/yaroslav-illiashenko',
	'/projects/galaxy-graduates/experts/ye-nuliakina',
	'/projects/galaxy-graduates/masters/a-seitablaiev',
	'/projects/galaxy-graduates/masters/d-rybalevskyi',
	'/projects/galaxy-graduates/masters/i-uryvskyi',
	'/projects/galaxy-graduates/masters/l-popov',
	'/projects/galaxy-graduates/masters/o-kravchuk',
	'/projects/galaxy-graduates/masters/o-pecherytsia',
	'/projects/galaxy-graduates/masters/o-zamiatin',
	'/projects/galaxy-graduates/masters/t-hubrii',
	'/projects/galaxy-graduates/masters/v-dovzhenko',
	'/projects/galaxy-graduates/masters/ye-nuliakina',
	'/projects/galaxy-graduates/festivals/slavianskyi-venok',
	'/projects/galaxy-graduates/groups/assorti',
	'/projects/galaxy-graduates/groups/intensyv-tykhon',
	'/projects/galaxy-graduates/plays/chuchelo-2016',
	'/projects/galaxy-graduates/plays/divchynka-z-vedmedykom-2025',
	'/projects/galaxy-graduates/plays/hrikh-2012',
	'/projects/galaxy-graduates/plays/romeo-i-dzhulietta-2025',
	'/projects/galaxy-graduates/plays/stekliannyi-zverynets-2016',
	'/projects/galaxy-graduates/plays/uryvky-z-klasyky-toi-shcho-otrymuie-liapasa-2012',
	'/projects/galaxy-graduates/plays/uryvky-z-klasyky-neznaiomka-o-bloka-2013',
	'/projects/galaxy-graduates/plays/uryvky-z-klasyky-asia-i-turhenev-2014',
	'/projects/galaxy-graduates/plays/uryvky-z-klasyky-unyzhennye-y-oskorblennye-2015',
	'/projects/galaxy-graduates/plays/den-narodzhennia-infanty-infanta-2026',
	'/projects/galaxy-graduates/plays/balahanchyk-bratev-hrymm-2019',
	'/projects/galaxy-graduates/plays/blondie-2020',
	'/projects/galaxy-graduates/plays/chapaiev-i-vasylisa-2021',
	'/projects/galaxy-graduates/plays/hde-vse-2015',
	'/projects/galaxy-graduates/plays/do-svydania-ovrah-2014',
	'/projects/galaxy-graduates/plays/feisbuchyk-2019',
	'/projects/galaxy-graduates/plays/foto-toplies-2018',
	'/projects/galaxy-graduates/plays/iak-podruzhytysia-z-chakalkoiu-2023',
	'/projects/galaxy-graduates/plays/skazka-ardennskoho-lesa-2017',
	'/projects/galaxy-graduates/plays/krestyky-nolyky-2008',
	'/projects/galaxy-graduates/plays/komnata-nevest-2008',
	'/projects/galaxy-graduates/plays/koralina-v-kriny-koshmariv-2020',
	'/projects/galaxy-graduates/plays/natashy-2013',
	'/projects/galaxy-graduates/plays/nikomu-ne-potribni-2023',
	'/projects/galaxy-graduates/plays/yzumrudnyi-horod-2007',
	'/projects/galaxy-graduates/plays/tin-2013',
	'/projects/galaxy-graduates/plays/v-poshukakh-natkhnennia-2021',
	'/projects/galaxy-graduates/plays/uryvky-z-klasyky-2023',
	'/projects/galaxy-graduates/plays/otryvky-yz-klassyky-2013',
	'/projects/galaxy-graduates/plays/otryvky-yz-klassyky-2014',
	'/projects/galaxy-graduates/plays/otryvky-yz-klassyky-2015',
	'/projects/galaxy-graduates/plays/otryvky-yz-klassyky-2016',
	'/projects/galaxy-graduates/plays/vse-lito-v-odyn-den-2020',
	'/projects/galaxy-graduates/plays/zona-turbulentnosty-2017',
	'/projects/galaxy-graduates/plays/shakhy-2014',
	'/projects/galaxy-graduates/plays/teatralnie-korolevstvo-2013',
	'/projects/galaxy-graduates/plays/eneida-2022',
	'/projects/galaxy-graduates/plays/alysa-v-zazerkalyy-2012',
	'/projects/galaxy-graduates/plays/chypollyno-2010',
	'/projects/galaxy-graduates/plays/durochka-2011',
	'/projects/galaxy-graduates/plays/feis-bu-chik-2018',
	'/projects/galaxy-graduates/plays/moia-voobrazylyia-2011',
	'/projects/galaxy-graduates/plays/moia-voobraziliia-2012',
	'/projects/galaxy-graduates/plays/rusalochka-2012',
	'/projects/galaxy-graduates/plays/skazky-skvoz-kamny-2014',
	'/projects/galaxy-graduates/plays/tolpa-odynokykh-2016',
	'/projects/galaxy-graduates/plays/veselyi-rodzher-2013',
	'/residents/adults/romanko',
	'/residents/adults/n-rybakova',
	'/residents/adults/dariia-maistrenko',
	'/projects/galaxy-graduates/darya-maystrenko',
	'/projects/galaxy-graduates/daniil-olenin',
	'/projects/galaxy-graduates/danylo-olienin',
	'/projects/galaxy-graduates/maryna-vishtaliuk-sukhanova',
	'/projects/galaxy-graduates/tetiana-nikitenko-2',
	'/projects/galaxy-graduates/kateryna-maktas',
	'/projects/galaxy-graduates/yana-lunieva',
	'/projects/galaxy-graduates/krystyna-nykolaieva',
	'/projects/galaxy-graduates/roman-arabadzhi',
	'/projects/galaxy-graduates/alla-brynza',
	'/projects/galaxy-graduates/yeva-shestaka',
	'/projects/galaxy-graduates/danylo-tomachynskyi',
	'/projects/galaxy-graduates/marharyta-reznik',
	'/projects/galaxy-graduates/mariia-beluhina',
	'/projects/galaxy-graduates/mila-adamyan',
	'/projects/galaxy-graduates/pavlo-maksymov',
	'/projects/galaxy-graduates/anastasiya-haftkovych',
	'/projects/galaxy-graduates/mariia-zyhar',
	'/projects/galaxy-graduates/yevheniia-burian',
	'/projects/galaxy-graduates/yuliana-tymonova',
	'/projects/galaxy-graduates/zlata-stoyanova'
];

/**
 * Службові сторінки: збираються, але поза індексом.
 *
 * Окремою константою від `PUBLIC_ENTRIES` навмисно. Обидва переліки їдуть у
 * `prerender.entries` — тобто сторінка мусить існувати в кожній мові, і
 * `generate-sitemap.ts` це перевіряє, — але плутати їх не можна: у службової
 * немає ані canonical, ані hreflang, і перевірка «canonical є» падала б на ній
 * щоразу.
 *
 * Джерело переліку — `src/lib/config/hiddenRoutes.ts` (BETA-CHECKLIST-v9 § 4.1).
 * Тут воно повторене дослівно, бо цей файл — конфіг збірки, а не модуль
 * застосунку: аліаса `$lib` і TypeScript тут немає. Збіг двох написань тримає
 * інваріант `src/beta-checklist.test.ts` — інакше це були б два списки, які
 * розходяться.
 */
import { relative, sep } from 'node:path';
import adapter from '@sveltejs/adapter-static';

const hiddenRoutesJson = JSON.parse(
	readFileSync(new URL('./src/lib/i18n/hidden-routes.json', import.meta.url), 'utf8')
);
const ratingsTargetJson = JSON.parse(
	readFileSync(new URL('./src/lib/ratings/firebase/ratings-target.json', import.meta.url), 'utf8')
);
const ratingsFunctionsOrigin = /** @type {`https://${string}.${string}`} */ (
	`https://${ratingsTargetJson.region}-${ratingsTargetJson.projectId}.cloudfunctions.net`
);
// Лише для окремої E2E/dev-збірки (`npm run test:e2e:ratings`, `dev:ratings`): у продакшн-збірці вимкнено (N-02).
const emuFsPort = Number(process.env.RATINGS_EMU_FS_PORT || 8184);
const emuAuthPort = Number(process.env.RATINGS_EMU_AUTH_PORT || 9196);
const emuFnPort = Number(process.env.RATINGS_EMU_FN_PORT || 5101);
// Будь-який dev-сервер (`vite dev`) теж має пускати емулятор: без цього перемикач
// бази на `npm run dev` впирався б у політику. `vite build` сюди не потрапляє.
const isViteDevServer = process.argv.some((arg) => arg === 'dev' || arg === 'serve');
const ratingsEmulatorOrigins =
	process.env.RATINGS_E2E_EMULATORS === '1' || isViteDevServer
		? /** @type {(`http://127.0.0.1:${number}` | `http://localhost:${number}`)[]} */ ([
				`http://127.0.0.1:${emuFsPort}`,
				`http://127.0.0.1:${emuAuthPort}`,
				`http://127.0.0.1:${emuFnPort}`,
				`http://localhost:${emuFsPort}`,
				`http://localhost:${emuAuthPort}`,
				`http://localhost:${emuFnPort}`
			])
		: /** @type {const} */ ([]);
const HIDDEN_ENTRIES = [
	`/${hiddenRoutesJson.betaChecklist}`,
	'/projects/galaxy-graduates/stats',
	`/${hiddenRoutesJson.teacherGrades}`
];
// Рейтингові оцінки ОТШ: без англійського дзеркала (05 §4, NF-10).
const RATINGS_ENTRIES = [`/${hiddenRoutesJson.ratings}`, `/${hiddenRoutesJson.ratings}/admin`];

/** @type {import('@sveltejs/kit/vite').Config} */
const config = {
	compilerOptions: {
		// defaults to rune mode for the project, except for `node_modules`. Can be removed in svelte 6.
		runes: ({ filename }) => {
			const relativePath = relative(import.meta.dirname, filename);
			const pathSegments = relativePath.toLowerCase().split(sep);
			const isExternalLibrary = pathSegments.includes('node_modules');

			return isExternalLibrary ? undefined : true;
		}
	},
	version: { pollInterval: 60000 },
	adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: '404.html',
			/*
			 * ПОПЕРЕДНЬОГО стискання немає, і це не економія на швидкості.
			 *
			 * Сайт публікується на GitHub Pages, а вона стискає відповіді на льоту
			 * й не робить узгодження на кшталт `gzip_static`: сусідній файл
			 * `index.html.gz` вона не віддасть нікому ніколи. Тобто 6444 файли, які
			 * створювало це вмикання, були мертвою вагою в артефакті.
			 *
			 * Але головне не вага, а те, що з нею збірка ПАДАЛА. `compress()` в
			 * `@sveltejs/kit` робить `Promise.all` без жодного обмеження й по два
			 * потоки на кожен формат: чотири дескриптори на файл, усі одночасно.
			 * Заміряно на цій збірці: 3220 файлів під стискання, тобто 12 880
			 * дескрипторів; процес умирав на 5726 із `EMFILE: too many open files`.
			 *
			 * Довго це виглядало як вада оточення — «на Windows мало дескрипторів».
			 * Насправді межа тут ні до чого: жодне оточення не витримає дванадцяти
			 * тисяч одночасних потоків, і на Linux у CI збірка теж підійшла б до
			 * межі, просто пізніше.
			 *
			 * Якщо колись з'явиться хост, що віддає передстиснуте, повертати треба
			 * не цей прапорець, а власний крок у `postbuild` з обмеженою
			 * паралельністю.
			 */
			precompress: false,
			strict: true
		}),
		// Домени взято зі зібраного бандла, а не зі здогадок: Firebase Auth,
		// Firestore, Google Analytics. Забути connect-src означає, що запити
		// блокуються мовчки, а код виглядає робочим.
		csp: {
			mode: 'auto',
			directives: {
				'default-src': ['self'],
				'script-src': [
					'self',
					themeScriptHash,
					'https://www.googletagmanager.com',
					'https://apis.google.com',
					// reCAPTCHA, яку підтягує Firebase Auth. Знайдено не в бандлі,
					// а в консолі браузера: сам виклик робить SDK у рантаймі.
					'https://www.google.com',
					'https://www.gstatic.com'
				],
				'connect-src': [
					'self',
					'https://*.googleapis.com',
					ratingsFunctionsOrigin,
					...ratingsEmulatorOrigins,
					'https://*.google-analytics.com',
					'https://*.analytics.google.com',
					'https://securetoken.google.com',
					// reCAPTCHA не лише завантажується, а й шле власні запити.
					// Знайдено в консолі браузера вже після того, як script-src
					// був виправлений: кожен шар CSP відкриває наступний.
					'https://www.google.com',
					// Те саме з клієнтом Google API: він є в script-src, а телеметрію
					// шле на /js/gen_204. Спіймав E2E на одній сторінці з двадцяти —
					// запит іде не завжди, тож око його могло б і не побачити.
					'https://apis.google.com',
					'https://*.sentry.io',
					'https://*.ingest.sentry.io'
				],
				'img-src': ['self', 'data:', 'blob:', 'https:'],
				// Без цієї директиви `default-src 'self'` мовчки блокував звуки
				// піаніно: сторінка й далі малювалася, клавіші підсвічувалися,
				// не було лише звуку. Локальний метроном тікера покривається
				// `self`, зовнішні семпли — ні.
				'media-src': ['self', 'https://carolinegabriel.com'],
				'style-src': ['self', 'unsafe-inline'],
				'font-src': ['self', 'data:'],
				'frame-src': [
					'self',
					'https://*.firebaseapp.com',
					'https://accounts.google.com',
					'https://www.google.com',
					'https://docs.google.com',
					// Санітайзер статей навмисно дозволяє <iframe> заради вбудованого
					// відео (`DOMPURIFY_HTML_CONFIG.ADD_TAGS`). Без цих джерел вийшло б
					// те саме, що зі звуком піаніно: розмітка проходить санітизацію, а
					// показати її політика не дає — і виглядає це як порожня рамка.
					'https://www.youtube.com',
					'https://www.youtube-nocookie.com',
					'https://player.vimeo.com'
				],
				// Firebase App Check створює Worker із blob-адреси.
				//
				// У продакшні це проходило через фолбек на `script-src`, а в dev —
				// ні. Причина в тому, що політика доставляється по-різному: dev-сервер
				// віддає її ЗАГОЛОВКОМ і додає nonce, adapter-static кладе мета-тегом
				// без nonce. Покладатися на фолбек уже двічі коштувало (media-src,
				// frame-src), тож директива задається явно й однаково для обох.
				'worker-src': ['self', 'blob:'],
				'object-src': ['none'],
				'base-uri': ['self'],
				'form-action': ['self']
			}
		},
		paths: {
			base: ''
		},
		prerender: {
			crawl: true,
			// Перелік перевіряється після збірки (scripts/generate-sitemap.ts):
			// `handleUnseenRoutes: 'ignore'` мовчки пропускає адресу, якої немає,
			// тож без перевірки помилка тут не видно ніде. Так у списку роками
			// жила неіснуюча '/test' і '/projects/spring-Odesa-theatre' з великою
			// «O» — остання збиралася лише тому, що Windows не розрізняє регістр.
			// Приведення на весь перелік, а не на кожен спред: `Array.map()` віддає
			// широкий `string[]`, і без цього кожен елемент масиву не збігався б із
			// очікуваним `/${string}` — сім помилок на рівному місці. Причина, чому
			// їх не бачили раніше, — у коментарі до `themeScriptHash`.
			entries: /** @type {Array<'*' | `/${string}`>} */ ([
				// Публічні сторінки перелічені ОДИН раз, а англійські адреси
				// виводяться з них нижче. Два списки поруч розійшлися б на першій
				// же новій сторінці, і розходження було б тихим: сторінка є
				// українською, англійською її немає, збірка зелена.
				//
				// Мову в шляху обробляє хук `reroute` (src/hooks.ts): маршрут
				// шукається за адресою без префікса, тож окремих файлів для
				// `/en/…` не існує й існувати не повинно.
				...PUBLIC_ENTRIES,
				...PUBLIC_ENTRIES.map((path) => (path === '/' ? '/en/' : `/en${path}`)),
				// Службові сторінки — так само двома мовами. § 5.5 канону вимагає
				// перевіряти саме існування сторінки в КОЖНІЙ мові: зникнути може не
				// сторінка, а лише англійське дзеркало, і це найтихіший з варіантів.
				...HIDDEN_ENTRIES,
				...HIDDEN_ENTRIES.map((path) => `/en${path}`),
				...RATINGS_ENTRIES,
				/*
				 * Адмінка мови в адресі не має: вона за входом, рендериться на
				 * клієнті й закрита `Disallow: /admin/` у robots.txt.
				 *
				 * Сторінок тут ВІСІМ, а не дві, і це не запас. У `build/` було лише
				 * `/admin/` і `/admin/login/`, бо решту prerender знаходить за
				 * посиланнями, а сторінка адмінки віддається порожньою оболонкою
				 * (`ssr = false`) — посилань у ній немає. Заміряно 7 вересня 2026 на
				 * зібраній статиці: `/admin/settings/`, `/admin/articles/`,
				 * `/admin/content/` віддавали 404. Тобто адмінка не переживала
				 * оновлення сторінки: F5 у налаштуваннях — і замість них «Сторінку не
				 * знайдено», а закладка на розділ не працювала взагалі. Після цих
				 * рядків усі вісім віддають 200 і ведуть на вхід, якщо сеанс не
				 * розпочато (заміряно там-таки).
				 *
				 * ЧОГО ЦЕ НЕ ЛІКУЄ: сторінки редактора `/admin/articles/<id>/`,
				 * `/admin/content/<id>/`, `/admin/pages/<id>/`. Їхні адреси залежать
				 * від запису в базі, тобто перелічити їх на збірці нема як, і F5 на
				 * відкритому записі й далі дає 404. Обхід — заходити зі списку.
				 */
				'/admin',
				'/admin/login',
				'/admin/articles',
				'/admin/articles/new',
				'/admin/content',
				'/admin/content/new',
				'/admin/pages',
				'/admin/pages/new',
				'/admin/settings',
				'/admin/users'
			]),
			// 'fail', а не 'warn': попередження в логу збірки не бачить ніхто —
			// CI показує результат кроку, а він і з попередженнями зелений.
			// Ловить сторінку, чий `load` віддає помилку під час prerender.
			//
			// ЧОГО ЦЕ НЕ ЛОВИТЬ — і це перевірено, а не припущено. Посилання на
			// шлях, якого немає серед маршрутів, сюди НЕ доходить: із
			// `fallback: '404.html'` адаптер у режимі SPA, і незіставлений шлях
			// не є помилкою. Експеримент: додано <a href="/does-not-exist-anywhere">
			// на прередерену сторінку — збірка пройшла з кодом 0, і адреса не
			// згадана в логу жодного разу.
			//
			// Тобто биті внутрішні посилання нічим не перевіряються. Перевірка
			// для них можлива лише над `build/` (SEO-v9 § 6.1) і мусить уміти
			// відрізняти їх від адрес динамічних маршрутів `/news/[id]` та
			// `/projects/[slug]`, яких у `build/` немає навмисно.
		handleHttpError: 'fail',
		handleUnseenRoutes: 'ignore'
	}
};

export default config;
