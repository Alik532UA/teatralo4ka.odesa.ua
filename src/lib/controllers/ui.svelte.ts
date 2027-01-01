import { getStorageKey } from '../config/storage';
import { storage } from '../services/storage';
import { SCROLLBAR_MODE_IDS, type ScrollbarMode } from '../config/scrollbarModes';
import { defaultsToApply, type AdminDefaults } from '../utils/uiDefaults';
import type { Theme } from '../config/themes';

/** Реекспорт для наявних імпортерів: тип живе в конфігу (див. `config/scrollbarModes`). */
export type { ScrollbarMode };

/**
 * Клас експортується поруч із синглтоном НЕ для другого екземпляра в застосунку,
 * а тому, що частина стану гідрується в конструкторі зі сховища. Перевірити таку
 * гідрацію на вже створеному синглтоні неможливо: його конструктор відпрацював
 * на імпорті модуля, до того як тест устиг щось покласти у сховище.
 */
export class UIState {
	isMenuOpen = $state(false);
	isPhonesModalOpen = $state(false);
	theme = $state<Theme>('light');
	/**
	 * Тема, яку показуємо «на пробу» під курсором, або `null`.
	 *
	 * Окремо від `theme`: та означає «що обрано» й лежить у сховищі, ця —
	 * «що зараз видно». Плутати їх не можна, інакше кнопка `.active` переїжджала
	 * б за курсором, а після відведення сторінка лишалася б у чужій темі.
	 */
	previewedTheme = $state<Theme | null>(null);
	backgroundType = $state<0 | 1 | 2 | 3 | 4>(4);
	isThemeChanging = $state(false);
	isLangChanging = $state(false);

	get isMobile() {
		if (typeof window === 'undefined') return false;
		return window.innerWidth <= 768;
	}

	// Debug toggles
	enableDynamicBackground = $state(true);
	enableBlurEffect = $state(true);
	/**
	 * Чим показувати положення на сторінці.
	 *
	 * `standard` — нативна смуга браузера, лише перефарбована під тему.
	 * `custom` — типове: накладка, що не зсуває вміст і лежить під заставкою.
	 * `custom` — власна смуга накладкою: не займає ширину, лежить під
	 *   заставкою і товщає при наближенні миші. Нативна цього не вміє.
	 * `minimap` — схематична мінімапа: блоки сторінки смужками.
	 * `minimap-full` — мінімапа зі справжнім зменшеним виглядом сторінки.
	 */
	scrollbarMode = $state<ScrollbarMode>('custom');

	/**
	 * Прокрутка від наведення на край смуги — «доводка».
	 *
	 * **Типове значення `false`.** Це єдине на смузі, що рухає сторінку без
	 * жодного вводу: курсор просто стоїть, і через секунду сторінка їде сама.
	 * Людина, яка припаркувала мишу біля правого краю — звична рука тягнеться
	 * туди до нативної смуги, — не має жодної підказки, що це було й де це
	 * прибрати. Тому вмикає її відвідувач, чекбоксом у тому ж меню, де вибирає
	 * режим (HOLD-SCROLL § 1).
	 *
	 * **Чому прапорець, коли 11.09.2026 механіку вирізали саме проти прапорця.**
	 * Тодішній аргумент — вимкнений механізм є мертвим кодом, який читається як
	 * зроблена робота (`PS-REACHABILITY`) — був правильний і лишається таким.
	 * Знімає його рівно одне: видимий чекбокс, яким увімкнений шлях досяжний
	 * відвідувачем. Без чекбокса правильним ходом було б не повертати нічого.
	 *
	 * У скрипт першого кадру НЕ йде, на відміну від `scrollbarMode`: нічого не
	 * малює й не ховає, тож на перший кадр не впливає. Адміністратор типового
	 * значення для нього не задає — воно завжди `false`.
	 */
	holdScroll = $state(false);

	/**
	 * Зациклена головна: сторінка не закінчується, а починається спочатку.
	 *
	 * **Типове значення `true`**, і це свідома зміна рішення, а не недогляд.
	 *
	 * Перша редакція ставила `false` — за зразком `holdScroll` вище, бо механізм
	 * міняє найбазовішу обіцянку сторінки: що в неї є кінець. Аргумент лишається
	 * правильним для ДОВОДКИ, і там типове значення не змінилося. Для зациклення
	 * він хибний, і різниця конкретна: доводка рухає сторінку БЕЗ вводу (курсор
	 * стоїть — сторінка їде), тобто робить те, чого читач не просив. Зациклення
	 * не рухає нічого саме: воно лише відповідає на власний рух читача, який
	 * докрутив до низу, тим, що там є ще. Це властивість сторінки, а не дія над
	 * людиною.
	 *
	 * Практичний бік вирішив те саме: при типовому `false` автор двічі повідомив
	 * «головна закінчується» — тобто настройка, якої не видно, читалася як
	 * незроблена робота. Перемикач лишається на місці й тепер ВИМИКАЄ; шлях до
	 * обох станів однаково досяжний, тож закид `PS-REACHABILITY` знято так само.
	 *
	 * Діє лише на десктопі й лише на головній — умови живуть у
	 * `controllers/endless`, бо це властивість розкладки, а не настройки.
	 * Тумблер показується теж за ними: перемикач, що нічого не змінює, гірший
	 * за його відсутність.
	 *
	 * У скрипт першого кадру не йде: на перший кадр не впливає, бо розгін
	 * зʼявляється вже після монтування, і на головній його ще й прикриває
	 * заставка. Типового значення від адміністратора немає — воно завжди `true`.
	 */
	endlessScroll = $state(true);

	/**
	 * Чи діють одиночні літерні скорочення сайту (`T` тема, `L` мова).
	 *
	 * **Це виконання WCAG SC 2.1.4 «Character Key Shortcuts», рівень A**
	 * (HOTKEYS-v9 § 3, `HK-WCAG-CHARACTER-KEY`, CRITICAL). Критерій вимагає
	 * щонайменше одне з трьох: вимкнути скорочення, перепризначити його або
	 * лишити чинним тільки у фокусі відповідного елемента. Тут обрано перше.
	 *
	 * **Чому саме перше.** Другий шлях (перепризначення) — це окремий екран і
	 * розвʼязання конфліктів на дві клавіші; він виправданий там, де скорочень
	 * десятки. Третій (лише у фокусі) для `T` і `L` неможливий за задумом: тема й
	 * мова змінюються з будь-якого місця сторінки, у цьому вся їхня користь.
	 * Лишається перемикач — і в проєкті вже є куди його покласти.
	 *
	 * **Кому це потрібно насправді.** Людям, які диктують текст голосом, і тим,
	 * хто користується клавіатурою з надмірними натисканнями: диктування
	 * розсипається на одиночні літери, і кожна `т` перемикала б тему. Саме тому
	 * критерій рівня A, а не AA.
	 *
	 * **Типове значення `true`** — скорочення лишаються для всіх, хто нічого не
	 * вибирав; критерій вимагає СПОСОБУ вимкнути, а не вимкненого стану.
	 *
	 * **Службові серії (`V`, `R`, `G`, `H`) під це не підпадають і навмисно
	 * лишаються чинними.** SC 2.1.4 говорить про скорочення, яке спрацьовує від
	 * ОДНОГО символу; серія вимагає від пʼяти до пʼятдесяти пʼяти натискань
	 * поспіль у вікні часу й скидається будь-якою іншою клавішею — надиктований
	 * текст такого не дає. Друга причина практична: `R` — аварійне скидання, і
	 * втратити його разом із вимкненими скороченнями означало б лишити людину без
	 * виходу саме тоді, коли сайт зламався.
	 */
	hotkeysEnabled = $state(true);
	/** Типовий шрифт — Zakon; `false` лише тоді, коли людина сама його вимкнула. */
	zakonFont = $state(true);

	/**
	 * Чи відкрита накладка пошуку.
	 *
	 * Тут, а не в шапці, бо відкривають її з ТРЬОХ місць: настільна кнопка,
	 * мобільна кнопка й клавіша «S» у `ui/ServiceLayer`. Локальний прапорець
	 * означав би другий обробник клавіатури поруч із головним — рівно те, що
	 * забороняє `keyboard-ownership.test.ts`.
	 *
	 * НЕ зберігається між сеансами навмисно: відкрите вікно пошуку — це стан
	 * хвилини, а не налаштування.
	 */
	searchOpen = $state(false);

	/**
	 * Чи відкрита накладка розширеного меню (повноформатна карта сайту на десктопі).
	 *
	 * Відкривається:
	 * 1. Гарячою клавішею «E» (KeyE) у `ui/ServiceLayer`.
	 * 2. Пунктом «Розширене меню» внизу десктопного меню `nav-dropdown-menu`.
	 * 3. Правим кліком миші (contextmenu) на `header-nav-manager-section`.
	 *
	 * НЕ зберігається між сеансами — це миттєвий стан навігаційного оверлею.
	 */
	siteMapOpen = $state(false);

	constructor() {
		if (typeof window !== 'undefined') {
			// Read theme from localStorage or OS settings
			const savedTheme = storage.get('theme') as 'light' | 'dark' | 'yellow' | null;
			if (savedTheme) {
				this.setTheme(savedTheme, { withBlur: false, smooth: false });
			} else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
				this.setTheme('dark', { withBlur: false, smooth: false });
			} else {
				this.setTheme('light', { withBlur: false, smooth: false });
			}
			
			// Read background type from localStorage
			const savedBg = storage.get('backgroundType') as '0' | '1' | '2' | '3' | '4' | null;
			if (savedBg) {
				this.backgroundType = parseInt(savedBg) as 0 | 1 | 2 | 3 | 4;
			}

			// Read debug settings from localStorage
			const enableDynBg = storage.get('enableDynamicBackground');
			if (enableDynBg !== null) {
				this.enableDynamicBackground = enableDynBg === 'true';
			}
			const enableBlur = storage.get('enableBlurEffect');
			if (enableBlur !== null) {
				this.enableBlurEffect = enableBlur === 'true';
			}
			// Вибір людини читається тут, а не в `ServiceLayer`: обробник монтується
			// пізніше за перший кадр, і між ними встигла б спрацювати клавіша.
			//
			// Порівнюються ОБИДВА значення, а не лише `'true'`. Запис під тим самим
			// ключем від іншої версії (чи зміна формату) при `=== 'true'` читався б як
			// «вимкнено» — тобто клавіші тихо зникли б у людей, які нічого не вибирали.
			// Не 'true' і не 'false' означає «не сказано», і діє типове значення.
			// Атрибут ставить і тут, а не лише скрипт першого кадру: той читає назву
			// ключа з `<meta>`, якої немає на сторінках без SSR (`/admin`), і там
			// вибраний «попередній» шрифт не застосовувався.
			this.applyFont(storage.get('font') !== 'previous');
			// Вибір в іншій вкладці (сайт і адмінка поруч) доходить без перезавантаження.
			window.addEventListener('storage', (event) => {
				if (event.key === getStorageKey('font')) this.applyFont(event.newValue !== 'previous');
			});

			const hotkeys = storage.get('hotkeysEnabled');
			if (hotkeys === 'true' || hotkeys === 'false') {
				this.hotkeysEnabled = hotkeys === 'true';
			}
			const mode = storage.get('scrollbarMode');
			if (mode !== null && SCROLLBAR_MODE_IDS.includes(mode as ScrollbarMode)) {
				this.scrollbarMode = mode as ScrollbarMode;
			} else {
				// Вибору немає — беремо типове значення від адміністратора, збережене
				// з попереднього візиту. Див. `applyDefaults`: воно ж читається в
				// скрипті першого кадру, тому смуга не мигає при завантаженні.
				const fallback = storage.get('scrollbarModeDefault');
				if (fallback !== null && SCROLLBAR_MODE_IDS.includes(fallback as ScrollbarMode)) {
					this.scrollbarMode = fallback as ScrollbarMode;
				}
			}
			// Як і `hotkeysEnabled`: не 'true' і не 'false' означає «не сказано», і
			// діє типове `false`. Порожній рядок чи сміття від сусіда по origin не
			// має вмикати механіку через truthiness. Типового значення від
			// адміністратора тут немає навмисно — див. поле `holdScroll`.
			const held = storage.get('holdScroll');
			if (held === 'true' || held === 'false') {
				this.holdScroll = held === 'true';
			}
			// Те саме правило читання, що й у двох попередніх: значення, яке не
			// є ані 'true', ані 'false', означає «не сказано».
			const endless = storage.get('endlessScroll');
			if (endless === 'true' || endless === 'false') {
				this.endlessScroll = endless === 'true';
			}


			// Listen to OS theme changes
			window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
				if (!storage.get('theme')) {
					this.setTheme(e.matches ? 'dark' : 'light');
				}
			});
		}
	}

	toggleMenu = () => {
		this.isMenuOpen = !this.isMenuOpen;
		// Блокуємо скрол при відкритому меню
		if (typeof document !== 'undefined') {
			document.body.style.overflow = this.isMenuOpen ? 'hidden' : '';
		}
	};

	closeMenu = () => {
		this.isMenuOpen = false;
		if (typeof document !== 'undefined') {
			document.body.style.overflow = '';
		}
	};

	/**
	 * Малює тему в документі — клас, атрибут і мета-схему. Нічого не зберігає.
	 *
	 * Витягнуто з `setTheme`, бо тепер тему малює ще й прев'ю під курсором
	 * (`previewTheme`). Копія цього списку класів була б найтихішою з можливих
	 * помилок: додану тему забули б прибирати, два класи лежали б на `html`
	 * одночасно, і переміг би той, чиї правила стоять пізніше в бандлі.
	 */
	private applyThemeToDocument(t: Theme) {
		if (typeof document === 'undefined') return;
		document.documentElement.setAttribute('data-theme', t);

		/*
		 * Мета-тег іде за темою — і для світлих це `only light`, а не `light`.
		 *
		 * Android Chrome перемальовує в темне кожну сторінку, яку вважає світлою
		 * без власної темної теми; єдиний документований спосіб відмовитися —
		 * ключове слово `only`. Розбір і замір — у докблоці `styles/global.css`
		 * поруч зі звуженням схеми, і ті самі рядки стоять у скрипті першого
		 * кадру `app.html`. Три місця звіряє `theme-appearance.test.ts`.
		 */
		const csMeta = document.querySelector('meta[name="color-scheme"]');
		if (csMeta) {
			const темна = t === 'dark' || t === 'dark-cyan' || t === 'dark-blue';
			csMeta.setAttribute('content', темна ? 'dark' : 'only light');
		}

		// Update classes
		document.documentElement.classList.remove('dark-theme', 'light-theme', 'yellow-theme', 'light-yellow-theme', 'dark-cyan-theme', 'dark-blue-theme');
		document.documentElement.classList.add(`${t}-theme`);
	}

	/**
	 * Показує тему «на пробу», поки курсор стоїть на її кнопці; `null` — вертає
	 * обрану.
	 *
	 * ## Чому не `setTheme`
	 *
	 * Прев'ю НЕ зберігається (`storage.set` тут немає) і не піднімає блюр: блюр
	 * гасить сторінку на 300 мс перед зміною, і на кожному русі курсора між
	 * шістьма кнопками екран блимав би шість разів. Тому прев'ю малює документ
	 * напряму, а `theme` — тобто «що обрано» — не змінює: кнопка `.active` і далі
	 * позначає справжню тему, і після відведення курсора все вертається саме до
	 * неї.
	 *
	 * ## Чому справжня зміна головніша
	 *
	 * Зміна теми блюру вже не піднімає, але параметр лишився, і з ним —
	 * очікування 300 мс. Поки воно триває, курсор зазвичай іде з кнопки, і
	 * `previewTheme(null)` повернув би СТАРУ тему поверх нової. Тому під час
	 * `isThemeChanging` прев'ю не робить нічого.
	 *
	 * Клас `theme-shifting` на `html` вмикає плавний перехід кольорів
	 * (`global.css`) — без нього тема мінялася б стрибком.
	 */
	/** Знімає клас плавного переходу, коли той доїхав. */
	private shiftTimer: ReturnType<typeof setTimeout> | null = null;

	previewTheme = (t: Theme | null) => {
		if (typeof document === 'undefined' || this.isThemeChanging) return;
		this.previewedTheme = t;
		/*
		 * Клас вішається й на показ, і на ПОВЕРНЕННЯ — його знімає лише таймер.
		 *
		 * Повернення до обраної теми — така сама зміна кольорів, і без класу вона
		 * стрибала б: показ плавний, відведення різке. Знімати клас тут-таки теж
		 * не можна, і це заміряно: вибір теми закриває панель, її прибирання
		 * кличе `previewTheme(null)`, і перехід обривався на 200-й мілісекунді з
		 * 560. Одне джерело зняття — таймер — прибирає обидві гонки.
		 */
		this.startThemeShift();
		this.applyThemeToDocument(t ?? this.theme);
	};

	/**
	 * Вмикає плавний перехід кольорів на час зміни теми.
	 *
	 * Тривалість із ЗАПАСОМ над 0,56 с із `global.css`: клас мусить дожити до
	 * кінця переходу, інакше останні кадри стрибнуть. Запас, а не те саме число,
	 * — щоб не тримати копію тривалості в двох місцях; кожен новий показ теми
	 * перезапускає таймер, тож зайві 340 мс нікого не чекають.
	 */
	private startThemeShift() {
		if (typeof document === 'undefined') return;
		document.documentElement.classList.add('theme-shifting');
		if (this.shiftTimer) clearTimeout(this.shiftTimer);
		this.shiftTimer = setTimeout(() => {
			document.documentElement.classList.remove('theme-shifting');
			this.shiftTimer = null;
		}, 900);
	}

	setTheme = async (t: Theme, options: { withBlur?: boolean; smooth?: boolean } = {}) => {
		/*
		 * `smooth: false` — перше застосування теми під час завантаження. Кольори
		 * вже виставив скрипт першого кадру, переходити нічим, а клас
		 * `theme-shifting` вішав перехід на КОЖЕН елемент: у галактиці це понад
		 * три тисячі переходів кольору на старті.
		 */
		const smooth = options.smooth ?? true;
		// Прев'ю могло вже намалювати цю тему в документі, а `theme` лишається
		// обраною — тож порівнюємо саме її, і клік по кнопці під курсором працює.
		if (this.theme === t) {
			if (smooth) this.previewTheme(null);
			else this.applyThemeToDocument(t);
			return;
		}

		/*
		 * ТЕМА МІНЯЄТЬСЯ БЕЗ БЛЮРУ — типове значення `false`.
		 *
		 * Просив автор: «при натисканні міняється з ефектом blur → без ефекту
		 * blur». Блюр гасив сторінку на 300 мс ПЕРЕД зміною, тобто ховав саме те,
		 * що людина хотіла побачити; а коли курсор стоїть на кнопці, сторінка вже
		 * показує цю тему прев'ю, і гасити її вдруге безглуздо. Замість гасіння —
		 * той самий плавний перехід кольорів, що й у прев'ю.
		 *
		 * Параметр лишається: він потрібен тому, хто захоче блюр назад точково, і
		 * ним же вимикали блюр раніше. Зміна МОВИ блюр зберігає (`isLangChanging`),
		 * тому напис перемикача в панелі звузився до мови.
		 */
		const withBlur = options.withBlur ?? false;

		if (withBlur && this.enableBlurEffect) {
			this.isThemeChanging = true;
			// Чекаємо повної тривалості блюру (0.3s) ДО зміни теми
			await new Promise((r) => setTimeout(r, 300));
		}

		this.theme = t;
		this.previewedTheme = null;
		if (smooth) this.startThemeShift();
		this.applyThemeToDocument(t);
		storage.set('theme', t);

		if (withBlur && this.enableBlurEffect) {
			// Даємо час на розчинення блюру
			setTimeout(() => {
				this.isThemeChanging = false;
			}, 300);
		}
	};

	setBackgroundType = (type: 0 | 1 | 2 | 3 | 4) => {
		this.backgroundType = type;
		if (type !== 0) {
			storage.set('backgroundType', type.toString());
		}
	};

	/**
	 * Явні значення замість `toggle()` — і це виправлення дефекту, а не смак.
	 *
	 * У панелі налаштувань обидва перемикачі показані парою кнопок «Вимк /
	 * Увімк», тобто радіо. Поки обидві кнопки гортали прапорець, натискання на
	 * ВЖЕ АКТИВНУ вимикало його: кнопка з підписом «Увімк» вимикала. Заміряно в
	 * браузері 2026-08-26 — три натискання по «Увімк» дали `false`, `true`,
	 * `false`.
	 *
	 * Гортання й не потрібне було: у фоні виклик стояв усередині `if`, який
	 * звіряв поточний стан із бажаним, тобто відтворював сеттер довшим шляхом.
	 */
	setDynamicBackground = (enabled: boolean) => {
		this.enableDynamicBackground = enabled;
		storage.set('enableDynamicBackground', enabled ? 'true' : 'false');
	};

	setBlurEffect = (enabled: boolean) => {
		this.enableBlurEffect = enabled;
		storage.set('enableBlurEffect', enabled ? 'true' : 'false');
	};

	/**
	 * Явне значення, а не `toggle()`.
	 *
	 * У панелі налаштувань це пара кнопок «Увімк / Вимк», тобто перемикач у формі
	 * радіо. Гортання (`this.x = !this.x`) у такій формі означає, що натискання
	 * на ВЖЕ активну кнопку вимикає її — контрол робить протилежне своєму підпису.
	 */
	setHotkeysEnabled = (enabled: boolean) => {
		this.hotkeysEnabled = enabled;
		storage.set('hotkeysEnabled', enabled ? 'true' : 'false');
	};

	private applyFont(enabled: boolean): void {
		this.zakonFont = enabled;
		if (typeof document === 'undefined') return;
		if (enabled) document.documentElement.removeAttribute('data-font');
		else document.documentElement.setAttribute('data-font', 'previous');
	}

	setZakonFont = (enabled: boolean) => {
		storage.set('font', enabled ? 'zakon' : 'previous');
		this.applyFont(enabled);
	};

	setScrollbarMode = (mode: ScrollbarMode) => {
		this.scrollbarMode = mode;
		storage.set('scrollbarMode', mode);
	};

	setHoldScroll = (on: boolean) => {
		this.holdScroll = on;
		storage.set('holdScroll', on ? 'true' : 'false');
	};

	setEndlessScroll = (on: boolean) => {
		this.endlessScroll = on;
		storage.set('endlessScroll', on ? 'true' : 'false');
	};

	/**
	 * Типові значення від адміністратора — для відвідувача, який САМ нічого не
	 * вибирав.
	 *
	 * Свій вибір ніколи не перебивається: інакше налаштування, зроблене
	 * відвідувачем, зникало б після кожної правки в адмінці, і виглядало б це як
	 * поламане збереження.
	 *
	 * Викликається один раз, коли приходять налаштування з Firestore. Тобто
	 * ПІСЛЯ першого кадру — і для фону та blur це невидимо, бо фон монтується
	 * пізніше, а blur діє лише під час зміни теми чи мови. Смуга помітна одразу,
	 * тому її типове значення ще й кешується у сховище: скрипт першого кадру
	 * читає його синхронно й наступний візит починається без стрибка.
	 */
	applyDefaults = (d: AdminDefaults) => {
		if (typeof window === 'undefined') return;

		// Саме рішення — у чистій функції: усередині рунного класу його неможливо
		// перевірити тестом, а правило «свій вибір головніший» варте перевірки.
		const apply = defaultsToApply(
			{
				backgroundType: storage.get('backgroundType'),
				enableDynamicBackground: storage.get('enableDynamicBackground'),
				enableBlurEffect: storage.get('enableBlurEffect'),
				scrollbarMode: storage.get('scrollbarMode')
			},
			d
		);

		if (apply.backgroundType !== undefined) this.backgroundType = apply.backgroundType;
		if (apply.enableDynamicBackground !== undefined) {
			this.enableDynamicBackground = apply.enableDynamicBackground;
		}
		if (apply.enableBlurEffect !== undefined) this.enableBlurEffect = apply.enableBlurEffect;
		if (apply.scrollbarMode !== undefined) this.scrollbarMode = apply.scrollbarMode;

		// Кеш пишеться завжди, навіть коли у відвідувача є власний вибір: якщо він
		// колись його скине, першим кадром має бути актуальне типове значення, а не
		// те, що діяло на момент його першого візиту.
		storage.set('scrollbarModeDefault', d.defaultScrollbar);
	};
}

export const ui = new UIState();
