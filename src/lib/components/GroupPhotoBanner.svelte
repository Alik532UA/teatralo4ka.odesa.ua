<script lang="ts">
	import { evenRows } from '#lib/utils/evenRows';
		import { ChevronLeft, ChevronRight } from '@lucide/svelte';
		import { staticAsset } from '#lib/utils/asset';
	import { t } from 'svelte-i18n';
	import { imageSize, type LocalImage } from '#lib/config/localImages';
	import { galleryGestures } from '#lib/utils/galleryGestures';
	import { tickCarouselProgress } from '#lib/utils/carouselInteraction';
	import PhotoLightbox, { type LightboxImage } from '#lib/components/PhotoLightbox.svelte';

	interface Props {
		/** Шляхи знімків. Порожній список — банера немає. */
		photos: readonly string[];
		/** Назва групи: йде в `alt`, у підписи крапок і в заголовок лайтбокса. */
		title: string;
		/** `'all'` — звичайне колесо гортає знімки, як на аватарці; типово воно лишається сторінці. */
		wheelMode?: 'all' | 'horizontal';
	}

	let { photos, title, wheelMode = 'horizontal' }: Props = $props();

	/**
	 * КОЖЕН знімок показується у ВЛАСНІЙ пропорції — нічого не кадрується.
	 *
	 * ## Дві попередні редакції, і чому обидві були неправильні
	 *
	 * Спершу коробка була 16:10 на всю стопку, а вертикальний знімок отримував
	 * свою пропорцію — «є хоч один портрет, значить коробка вертикальна». На
	 * стопці з самих портретів це працювало, а на змішаній ні: у «ТВ Продакшн»
	 * один вертикальний знімок із п'яти зробив коробку вертикальною, і афіша
	 * 1280×850 втратила половину ширини.
	 *
	 * Тоді правило стало «більшість або порівну» — і зламалося дзеркально:
	 * коробка лишилася горизонтальною, а той самий вертикальний знімок у ній
	 * зрізало згори й знизу. Автор побачив і це: «вертикальні фотографії сильно
	 * відрізані».
	 *
	 * Спільна помилка обох редакцій — сама ідея ОДНІЄЇ пропорції на різні
	 * знімки: при ній хтось завжди втрачає. Тому пропорцію задає той знімок,
	 * який показується ЗАРАЗ, і жоден не кадрується взагалі.
	 *
	 * ## Чому сторінка від цього не стрибає
	 *
	 * Висота обмежена `МАКС_ВИСОТА`, а ширина рахується з неї та з пропорції.
	 * Тобто вертикальний знімок стає ВУЖЧИМ, а не вищим: у горизонтального
	 * 820×545, у вертикального 450×600. Різниця у висоті 55 px замість двох
	 * різних форматів на всю ширину.
	 */
	const МАКС_ШИРИНА = 820;
	const МАКС_ВИСОТА = 600;

	/** Кожні стільки мілісекунд банер перегортається сам. */
	const ROTATE_MS = 5000;

	/** Знімки лежать стопкою й перемикаються прозорістю, як у героя на головній. */
	let index = $state(0);
	/**
	 * Лічильник РУЧНИХ перемикань — залежність таймера, а не число для показу.
	 *
	 * Автор описав ваду точно: «можна перемкнути вручну приблизно на 6 секунді і
	 * одразу автоматика спрацює і знову перемкнеться». Таймер жив своїм життям і
	 * про стрілку не знав, тож ручний крок міг прожити частку секунди.
	 *
	 * Кожне натискання збільшує лічильник, ефект таймера це читає — і Svelte
	 * перезапускає його з нуля. Тобто після ручного кроку до автоматичного знову
	 * повні п'ять секунд.
	 */
	let ручних = $state(0);
	let lightboxOpen = $state(false);
	let lightboxIndex = $state(0);

	/**
	 * Що показуємо НАСПРАВДІ — індекс, приведений у межі переліку.
	 *
	 * ## Що зламалося без цього
	 *
	 * Кроки: зайти на `/groups/tu-154/` (два знімки), дочекатися, поки
	 * автоперегортання перемкне на другий, і перейти по зв'язку родоводу на
	 * `/groups/freestyle/` (один знімок). Банер порожній.
	 *
	 * Причина не в даних. Маршрут той самий — `groups/[slug]`, — тож компонент
	 * НЕ перемонтовується, а `index` лишається станом попередньої групи, тобто
	 * одиницею. У розмітці активний знімок обирає `index === i`, а `i` тепер
	 * буває лише нулем: жоден не збігається, і стопка малює нічого. Крапок для
	 * порятунку теж немає — їхній рядок з'являється лише при двох і більше
	 * знімках.
	 *
	 * ## Обмеження І скидання — два запобіжники, і це навмисно
	 *
	 * Заміряно (dev, перехід ТУ-154 → FreeStyle): без обох знімок FreeStyle не
	 * отримує `is-active` — банер порожній. Скидання `index` у гілці «менше двох
	 * знімків» (нижче) саме собою цей шлях лагодить: перевірено окремим
	 * проходом, знімок активний.
	 *
	 * Тобто обмеження тут НЕ тому, що без нього не працює. Воно тому, що
	 * скидання тримається на ефекті — на тому, що той спрацює й не вийде
	 * раніше. Баг виріс рівно з передчасного `return` у цьому ж ефекті, і
	 * наступний такий `return` поверне його. Обмеження ж робить порожній банер
	 * НЕМОЖЛИВИМ незалежно від стану: розмітка не має способу попросити знімок,
	 * якого в переліку немає.
	 */
	const активний = $derived(photos.length === 0 ? 0 : Math.min(index, photos.length - 1));

	/**
	 * Випадковий перший знімок і автоперегортання — обидва ТІЛЬКИ в ефекті.
	 *
	 * Сторінка потрапляє в prerender: якби початковий індекс вибирався в тілі
	 * компонента, сервер поклав би в HTML один знімок, а гідратація в браузері
	 * — інший, і розмітка розійшлася б із тією, що прийшла з мережі. Ефект
	 * виконується вже після гідратації, тож обидві сторони збігаються.
	 *
	 * Таймер зупиняється, поки відкритий лайтбокс: інакше знімок під ним
	 * змінювався б сам, і на закритті людина бачила б не те, що відкривала.
	 */
	$effect(() => {
		const total = photos.length;
		if (total < 2) {
			// Група з одним знімком: перегортати нічого, але стан мусить лишитися
			// правдивим — інакше `index` тягне за собою одиницю з попередньої групи.
			index = 0;
			return;
		}
		index = Math.floor(Math.random() * total);
	});

	/*
	 * Таймер живе ОКРЕМО від вибору першого кадру, і це не косметика поділу.
	 *
	 * Обидва були одним ефектом, а щоб скидати таймер на ручне перегортання,
	 * ефект мусить перезапускатися — і тоді разом із таймером перезапускався б
	 * випадковий перший кадр, тобто стрілка стрибала б на будь-який знімок
	 * замість наступного.
	 */
	let currentProgress = $state(0);
	let isHovered = $state(false);
	let isFocusWithin = $state(false);
	const isEngaged = $derived(lightboxOpen || isHovered || isFocusWithin);

	$effect(() => {
		// Читаємо лічильник навмисно: саме він і перезапускає таймер.
		const _ = ручних;
		const total = photos.length;
		currentProgress = 0;
		if (total < 2) return;

		let rafId: number;
		let last = performance.now();
		function tick(now: number) {
			const dt = Math.min(now - last, 100);
			last = now;
			const res = tickCarouselProgress(currentProgress, dt, ROTATE_MS, isEngaged);
			currentProgress = res.progress;
			if (res.advanced) {
				index = (index + 1) % total;
			}
			rafId = requestAnimationFrame(tick);
		}
		rafId = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(rafId);
	});

	/**
	 * Коробка ОДНА на всю стопку — і це третя редакція правила.
	 *
	 * Друга редакція (6 вересня) давала коробці пропорцію того знімка, який
	 * показується ЗАРАЗ: жоден кадр не різався, зате коробка міняла розмір на
	 * кожному перегортанні. На сторінці групи це смикало все, що нижче, а в
	 * плашці випускника — сусідні плашки, бо їхню розкладку рахують за
	 * заміряними висотами. Автор назвав це прямо: «не зафіксований по висоті і
	 * як наслідок при переключені фотографій стрибає інші елементи».
	 *
	 * Тепер пропорція береться з НАЙШИРШОГО знімка стопки, а всередині лишається
	 * `object-fit: contain`. Це не повернення до кадрування, і ось чому: у
	 * коробці з пропорцією найширшого будь-який вужчий знімок вписується цілком
	 * — він масштабується до її ВИСОТИ й отримує поля з боків. Тобто коробка
	 * стоїть нерухомо, а жоден кадр не втрачає ані пікселя.
	 *
	 * Заміряно на «ТВ Продакшн» (чотири горизонтальні 1280×850 і один
	 * вертикальний 960×1280): коробка 820×545 на всіх п'яти, вертикальний
	 * показується як 409×545 по центру.
	 */
	const пропорції = $derived(
		photos.map((photo) => {
			const { width, height } = imageSize(photo as LocalImage);
			return width / height;
		})
	);
	const найширша = $derived(Math.max(...пропорції));
	const пропорція = $derived(`${найширша}`);
	const ширина = $derived(Math.round(Math.min(МАКС_ШИРИНА, МАКС_ВИСОТА * найширша)));

	/**
	 * Гортання стрілками — по колу, як і автоперегортання.
	 *
	 * `stopPropagation` обов'язковий: стрілки лежать усередині коробки, а вона
	 * сама відкриває лайтбокс. Без цього натискання на стрілку і гортало б, і
	 * відкривало повний екран — тобто робило б дві дії замість однієї.
	 */
	function гортати(крок: number, подія: MouseEvent) {
		подія.stopPropagation();
		index = (активний + крок + photos.length) % photos.length;
		ручних += 1;
	}

	const lightboxImages = $derived<LightboxImage[]>(
		photos.map((photo) => ({ src: staticAsset(photo), alt: title, title }))
	);

	const gestures = $derived({
		count: () => photos.length,
		next: () => {
			index = (активний + 1) % photos.length;
			ручних += 1;
		},
		prev: () => {
			index = (активний - 1 + photos.length) % photos.length;
			ручних += 1;
		},
		wheelMode
	});

	function open() {
		lightboxIndex = активний;
		lightboxOpen = true;
	}
</script>

{#if photos.length}
	<!--
		Клікабельна коробка, а не кожен знімок окремо: вони лежать стопкою й
		перемикаються прозорістю, тож клік мусить ловити сама коробка — інакше
		він діставався б лише верхньому.

		Але ловить його ОКРЕМА КНОПКА поверх стопки, а не сама коробка з
		`role="button"`. Доти було саме так — і разом зі стрілками, доданими
		того ж дня, вийшли дві кнопки ВСЕРЕДИНІ третьої. Браузер таку розмітку
		лагодить мовчки, а зчитувач екрана читає стрілку як частину великої
		кнопки «відкрити»; гейт `e2e/nested-interactive.spec.ts` назвав обидві
		сторінки поіменно. Тепер кнопка відкриття й стрілки — СУСІДИ, і
		`stopPropagation` у стрілках більше нічого не рятує: він лишається лише
		для випадку, коли клік летить крізь `backdrop-filter`.
	-->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="banner"
		style:aspect-ratio={пропорція}
		style:max-width={`${ширина}px`}
		{@attach galleryGestures(gestures)}
		data-testid="group-photo-banner"
		onmouseenter={() => (isHovered = true)}
		onmouseleave={() => (isHovered = false)}
		onfocusin={() => (isFocusWithin = true)}
		onfocusout={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) isFocusWithin = false; }}
	>
		<div class="banner__viewport">
			<div
				class="banner__track"
				style="transform: translateX(-{активний * 100}%);"
			>
				{#each photos as photo, i (photo)}
					{@const size = imageSize(photo as LocalImage)}
					<div
						class="banner__slide"
						class:is-active={активний === i}
						aria-hidden={активний !== i}
					>
						<img
							src={staticAsset(photo)}
							alt={title}
							class="banner__img"
							class:is-active={активний === i}
							loading="eager"
							fetchpriority={i === 0 ? 'high' : 'low'}
							decoding="async"
							width={size.width}
							height={size.height}
							data-testid="group-photo-img-{i}"
						/>
					</div>
				{/each}
			</div>
		</div>

		<button
			type="button"
			class="banner__open"
			aria-label={title}
			onclick={open}
			data-testid="group-photo-open-btn"
		></button>

		{#if photos.length > 1}
			<button
				type="button"
				class="banner__nav banner__nav--prev"
				aria-label={$t('common.prev')}
				onclick={(e) => гортати(-1, e)}
				data-testid="group-photo-prev-btn"
			>
				<ChevronLeft size={28} aria-hidden="true" />
			</button>
			<button
				type="button"
				class="banner__nav banner__nav--next"
				aria-label={$t('common.next')}
				onclick={(e) => гортати(1, e)}
				data-testid="group-photo-next-btn"
			>
				<ChevronRight size={28} aria-hidden="true" />
			</button>
		{/if}
	</div>

	{#if photos.length > 1}
		<!--
			Рядок точок пагінації слухає наведення курсора для реверсу автопрокрутки, самі точки є доступними кнопками.
		-->
		<!-- svelte-ignore a11y_interactive_supports_focus -->
		<div
			class="banner__dots" {@attach evenRows}
			role="tablist"
			aria-label={title}
			{@attach galleryGestures(gestures)}
			onmouseenter={() => (isHovered = true)}
			onmouseleave={() => (isHovered = false)}
		>
			{#each photos as photo, i (photo)}
				<button
					type="button"
					class="banner__dot"
					class:is-active={активний === i}
					role="tab"
					aria-selected={активний === i}
					aria-label={`${title} — ${i + 1}`}
					onclick={() => { index = i; ручних += 1; }}
					data-testid="group-photo-item-{i}"
				>
					<span class="banner__dot-track">
						{#if активний === i}<span class="banner__dot-progress" style="width: {(currentProgress * 100).toFixed(2)}%;"></span>{/if}
					</span>
				</button>
			{/each}
		</div>
	{/if}

	<PhotoLightbox
		images={lightboxImages}
		currentIndex={lightboxIndex}
		isOpen={lightboxOpen}
		onclose={() => (lightboxOpen = false)}
	/>
{/if}

<style>
	/*
	 * Відступи знизу — ЗМІННІ, бо в банера тепер два дуже різні місця.
	 *
	 * На сторінці групи, вистави й фестивалю він шапка: під ним іде решта
	 * сторінки, і повітря там доречне. У плашці випускника він вміст картки, і
	 * ті самі 1rem + 2rem дали 78 px порожнечі під крапками — автор побачив це
	 * одразу: «завеликі відступи перед і до контексту».
	 *
	 * Типові значення лишаються тими, що були, тож три сторінки-шапки не
	 * змінилися ані на піксель; плашка задає свої нулі.
	 */
	/*
	 * Коробка ПРОЗОРА: рамку, заокруглення й тінь носить сам знімок.
	 *
	 * Доти вони були на коробці, а коробка з версії «одна пропорція на стопку»
	 * ширша за вужчі знімки — отже рамка обводила порожні поля обабіч кадру.
	 * Автор побачив це одразу: «обводка не по фотографії, а по розміру
	 * контейнера для фотографії».
	 *
	 * Тому тут лишається сама лише геометрія (пропорція, стеля ширини) і
	 * поведінка (клік, наведення), а вигляд переїхав на `.banner__img`.
	 */
	.banner {
		position: relative;
		width: 100%;
		max-width: 820px;
		margin: 0 auto var(--banner-gap, 1rem);
		cursor: pointer;
		user-select: none;
		-webkit-user-select: none;
		transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
	}

	/*
	 * Наведення піднімає ЗНІМОК, а не коробку.
	 *
	 * Тінь висіла на коробці, а коробка ширша за вужчі кадри — виходив
	 * прямокутник із тінню обабіч фотографії, який під курсором ще й
	 * підсвічувався. Автор назвав це так: «має свій фон з тіню який дивно
	 * виглядає при наведені курсора». Сама коробка лишається без жодного
	 * вигляду: вона тільки тримає розмір і ловить клік.
	 */
	.banner:hover {
		transform: scale(1.01);
	}
	.banner:hover .banner__img,
	.banner:focus-visible .banner__img {
		box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
	}

	.banner:focus-visible {
		outline: 2px solid var(--accent-primary);
		outline-offset: 4px;
	}

	/* Внутрішня рамка — той самий прийом, що в героя на головній: вона лежить
	   ПОВЕРХ знімка й не займає місця, тож не змінює його пропорцій. */


	.banner__viewport {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: 20px;
	}

	.banner__track {
		position: absolute;
		inset: 0;
		display: flex;
		width: 100%;
		height: 100%;
		transition: transform 1.4s cubic-bezier(0.22, 1, 0.36, 1);
		will-change: transform;
	}

	.banner__slide {
		flex: 0 0 100%;
		width: 100%;
		height: 100%;
		min-width: 100%;
		max-width: 100%;
		position: relative;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		justify-content: center;
		transition:
			opacity 1.4s cubic-bezier(0.22, 1, 0.36, 1),
			transform 1.4s cubic-bezier(0.22, 1, 0.36, 1);
		opacity: 0.35;
		transform: scale(0.97);
	}

	.banner__slide.is-active {
		opacity: 1;
		transform: scale(1);
	}

	/*
	 * Знімок займає РІВНО свій прямокутник, а не всю коробку.
	 *
	 * `height: 100%` + `width: auto` дає точний кадр, бо коробка має пропорцію
	 * НАЙШИРШОГО знімка стопки: будь-який інший вужчий, отже за висотою він
	 * вписується завжди, а ширину бере свою. `margin: auto` між нульовими
	 * `inset` центрує його в коробці.
	 *
	 * Через це рамка й тінь тепер обводять сам кадр. `outline` замість `border`
	 * навмисно: рамка не змінює розміру елемента, тобто не з'їдає ані пікселя
	 * зображення, і при цьому повторює заокруглення.
	 */
	.banner__img {
		position: absolute;
		inset: 0;
		margin: auto;
		width: auto;
		height: auto;
		max-width: 100%;
		max-height: 100%;
		display: block;
		object-fit: contain;
		border-radius: 20px;
		outline: 16px solid light-dark(rgb(0 0 0 / 0.08), rgba(255, 255, 255, 0.15));
		outline-offset: -16px;
		box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
		opacity: 0.35;
		transition:
			opacity 1.4s cubic-bezier(0.22, 1, 0.36, 1),
			box-shadow 0.4s ease;
	}

	.banner__img.is-active {
		opacity: 1;
	}

	/*
	 * Стрілки — поверх знімка, як у лайтбоксі. Ціль дотику 44×44 (WCAG 2.2
	 * SC 2.5.8), тож кружечок саме такий і на телефоні не меншає.
	 */
	/*
	 * Кнопка відкриття — прозорий шар на всю коробку, ПІД стрілками.
	 *
	 * Саме шар, а не `role` на коробці: інакше стрілки опиняються всередині
	 * кнопки. Порядок за `z-index`, а не за порядком у розмітці: кнопка стоїть
	 * першою, щоб у табуляції «відкрити» йшло перед «гортати».
	 */
	.banner__open {
		position: absolute;
		inset: 0;
		z-index: 1;
		width: 100%;
		height: 100%;
		padding: 0;
		border: none;
		background: transparent;
		cursor: zoom-in;
	}
	.banner__open:focus-visible {
		outline: 2px solid var(--galaxy-accent, #8cc4ff);
		outline-offset: -4px;
		border-radius: 20px;
	}

	.banner__nav {
		position: absolute;
		z-index: 2;
		top: 50%;
		transform: translateY(-50%);
		width: 44px;
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		border: var(--hairline-width) solid rgba(255, 255, 255, 0.25);
		border-radius: 50%;
		background: rgba(15, 23, 42, 0.45);
		backdrop-filter: blur(6px);
		color: #ffffff;
		cursor: pointer;
		transition:
			background 0.2s ease,
			transform 0.2s ease;
	}

	.banner__nav--prev {
		left: 12px;
	}

	.banner__nav--next {
		right: 12px;
	}

	.banner__nav:hover {
		background: rgba(15, 23, 42, 0.7);
		transform: translateY(-50%) scale(1.08);
	}

	.banner__nav:focus-visible {
		outline: 2px solid var(--accent-primary);
		outline-offset: 3px;
	}

	/*
	 * КРАПКИ НЕ СТИСКАЮТЬСЯ Й ПЕРЕНОСЯТЬСЯ.
	 *
	 * Флекс типово дозволяє елементам худнути, і на довгій галереї це ламало їх
	 * до невпізнання: у галереї випускника 29 знімків, тобто 29×9 px плюс 28
	 * проміжків — 485 px у колонку, вужчу за це. Кожна крапка стискалася до
	 * двох пікселів завширшки, лишаючись дев'ять заввишки, і ряд круглих крапок
	 * перетворювався на частокіл рисок. Автор надіслав знімок саме такого ряду.
	 *
	 * Банер задумувався під кілька знімків групи, і доти цього не траплялося;
	 * галерея анкети підключила його до списку на порядок довшого.
	 */
	.banner__dots { --dot-pad-block: 9px; --dot-pad-inline: 0px; display: flex; flex-wrap: wrap; justify-content: center; column-gap: 0.5rem; row-gap: calc(2 * var(--dot-pad-block) + 0.5rem); margin-bottom: var(--banner-dots-gap, 2rem); }
	.banner__dot { box-sizing: content-box; position: relative; flex: none; width: 22px; height: 5px; padding-block: var(--dot-pad-block); padding-inline: var(--dot-pad-inline); margin-block: calc(-1 * var(--dot-pad-block)); margin-inline: calc(-1 * var(--dot-pad-inline)); border: none; background: none; cursor: pointer; transition: width 0.3s ease; }
	.banner__dot-track { position: absolute; inset-block: var(--dot-pad-block); inset-inline: var(--dot-pad-inline); border-radius: 3px; background: color-mix(in srgb, var(--galaxy-muted, #a8bfe0), transparent 55%); overflow: hidden; pointer-events: none; transition: background-color 0.25s ease; }
	.banner__dot:hover .banner__dot-track { background: color-mix(in srgb, var(--galaxy-muted, #a8bfe0), transparent 20%); }
	.banner__dot.is-active { width: 44px; }
	.banner__dot-progress { display: block; height: 100%; width: 0%; border-radius: 3px; background: var(--galaxy-accent, #8cc4ff); box-shadow: 0 0 8px color-mix(in srgb, var(--galaxy-accent, #8cc4ff), transparent 50%); }
	.banner__dot:focus-visible { outline: 2px solid var(--galaxy-accent, #8cc4ff); outline-offset: 3px; }
	@media (prefers-reduced-motion: reduce) { .banner__dot-progress { width: 100% !important; } }


	/*
	 * Світле й темне значення — парою в самій властивості.
	 *
	 * Доти світлі значення стояли окремим правилом під селектором однієї теми
	 * (`light`), а тем шість: дві ЖОВТІ теми теж світлі, але тим селектором не
	 * накривалися й отримували оформлення для темного тла. Розбір і замір — у
	 * докблоці `VerificationNoticeBanner`, з якого почалася ця правка.
	 */
</style>
