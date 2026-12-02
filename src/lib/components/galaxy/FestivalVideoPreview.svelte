<script lang="ts">
	import { t } from 'svelte-i18n';
	import { Play } from '@lucide/svelte';
	import VideoModal from '#lib/components/VideoModal.svelte';
	import { parseVideoUrl } from '#lib/utils/videoEmbed';

	/**
	 * Запис поїздки КАДРОМ, а не пілюлею з написом.
	 *
	 * ## Навіщо окремий компонент, коли є `GraduateVideoButton`
	 *
	 * Прохання автора: «там, де основна верхня карусель, ліворуч відео прев'ю,
	 * а праворуч фотографії карусель». Кнопка-пілюля для цього місця не
	 * годиться за розміром: поруч зі стопкою знімків заввишки 600 px вона
	 * виглядала б як загублений напис.
	 *
	 * Додати `GraduateVideoButton` другий вигляд прапорцем було першим планом і
	 * поганим: той компонент стоїть у картці випускника, у репертуарі майстра й
	 * на записах уривків — тобто в місцях, де саме пілюля й потрібна, — і
	 * кожен, хто його читатиме, мусив би тримати в голові два несумісні
	 * вигляди. Спільне в них — не розмітка, а `VideoModal` і `parseVideoUrl`, і
	 * саме їх обидва й беруть.
	 *
	 * ## Чому кадр із YouTube, а не власний знімок
	 *
	 * `posterUrl` YouTube віддає статичною адресою без API й без ключа
	 * (`videoEmbed.ts`). Свій кадр означав би ще один файл у `static/` на
	 * кожну поїздку із записом — і той файл старів би окремо від самого
	 * ролика.
	 *
	 * Компонент нічого не малює, коли кадру немає: Vimeo без свого API його не
	 * дає, і порожній прямокутник поруч із каруселлю був би гіршим за
	 * відсутність. Сторінка в такому разі лишає стару пілюлю під назвою —
	 * умову тримає вона, а не цей компонент.
	 */
	interface Props {
		/** Посилання на запис. Без кадру компонент не малює нічого. */
		videoUrl?: string;
		/** Назва поїздки: у `alt`, у підказці й у заголовку плеєра. */
		title: string;
		/** Власний напис замість типового «Дивитися запис». */
		label?: string;
		testid?: string;
		/**
		 * Тягнутися на всю висоту місця замість власних 16:9.
		 *
		 * Прохання автора: «відео та фото зробити рівні по висоті». Висоту в
		 * парі задає стопка знімків — вона в кожного кадру своя, — тож кадр
		 * запису не може мати сталої пропорції й мусить брати чужу.
		 *
		 * Прапорцем, а не завжди: поза парою (де компонент може опинитися
		 * далі) висоти ззовні немає, і `height: 100%` дав би нуль.
		 */
		fill?: boolean;
	}

	let { videoUrl, title, label, testid = 'festival-video-btn', fill = false }: Props = $props();

	const video = $derived(parseVideoUrl(videoUrl));
	let open = $state(false);
</script>

{#if video?.posterUrl}
	<button
		type="button"
		class="preview"
		class:preview--fill={fill}
		onclick={() => (open = true)}
		aria-label={`${label ?? $t('galaxy.watchRecording')} — ${title}`}
		data-testid={testid}
	>
		<!--
			`hqdefault` YouTube — завжди 480×360, і це не здогад, а стала його
			адреси. Атрибути стоять, щоб місце під кадр відвели до завантаження
			(PERFORMANCE-v9 § 3.2): без них пара «запис — знімки» стрибала б
			рівно на висоту кадру.
		-->
		<img src={video.posterUrl} alt="" width="480" height="360" loading="eager" decoding="async" />

		<span class="preview__play" aria-hidden="true">
			<Play size={26} />
		</span>

		<span class="preview__label">{label ?? $t('galaxy.watchRecording')}</span>
	</button>

	<VideoModal video={open ? video : null} {title} onclose={() => (open = false)} />
{/if}

<style>
	/*
	 * Кадр 16:9, а не 4:3 самого файлу.
	 *
	 * `hqdefault` приходить 480×360, але сам ролик у ньому вписаний у 16:9 —
	 * зверху й знизу чорні поля. `object-fit: cover` на пропорції 16/9 зрізає
	 * саме їх, тобто показує кадр, а не файл.
	 */
	.preview {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
		border-radius: 14px;
		overflow: hidden;
		transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
	}

	/*
	 * У парі зі стопкою знімків пропорція ЧУЖА, а не своя.
	 *
	 * Прохання автора — «відео та фото зробити рівні по висоті», а висоту там
	 * задає банер: вона в кожного знімка своя. Тому власна пропорція
	 * скасовується, і кадр бере висоту рядка сітки.
	 *
	 * `object-fit: cover` на знімку при цьому не спотворює його, а ЗРІЗАЄ — і
	 * зрізає передусім чорні поля: `hqdefault` приходить 4:3 із вписаним у
	 * нього кадром 16:9. Тобто перше, що втрачається при більшій висоті, —
	 * саме порожнеча згори й знизу.
	 */
	.preview--fill {
		aspect-ratio: auto;
		height: 100%;
	}

	.preview img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: 14px;
	}

	.preview:hover {
		transform: scale(1.01);
	}

	.preview:focus-visible {
		outline: 2px solid var(--accent-primary);
		outline-offset: 4px;
	}

	/*
	 * Кнопка відтворення — колом поверх кадру.
	 *
	 * Колір беремо токенами, а не космічною синькою: сторінка фестивалю живе в
	 * темі сайту, і жорсткий колір у світлій темі виглядав би чужим. Та сама
	 * причина, що в `GraduateVideoButton`.
	 */
	.preview__play {
		position: absolute;
		inset: 0;
		margin: auto;
		width: 66px;
		height: 66px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: var(--bg-surface, rgb(3 6 20 / 0.55));
		color: var(--accent-text, #cfe4ff);
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
		transition:
			transform 0.25s ease,
			background-color 0.25s ease;
	}

	.preview:hover .preview__play {
		transform: scale(1.08);
	}

	/*
	 * Підпис унизу кадру, а не поруч: він потрібен тому, хто не впізнав
	 * трикутник відтворення, і не мусить забирати місце в самого кадру.
	 */
	/*
	 * Градієнт щільніший за початковий: `rgba(0,0,0,0.6) → transparent` залишав
	 * верхню частину повністю прозорою, і в світлій темі білий текст лежав на
	 * сірому тлі (~#b3b3b3, контраст 2.11 — заміряно `galaxy-theme-colors`
	 * 2026-09-14). Нова крива тримає достатню щільність до 70 % висоти плашки.
	 */
	.preview__label {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		padding: 0.85rem 0.6rem 0.5rem;
		font-size: 0.85rem;
		font-weight: 600;
		color: #fff;
		text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
		/*
		 * ДРУГЕ ущільнення, і воно теж заміряне. Крива 0.7 → 0.35 тримала
		 * контраст лише на темних постерах: на світлому кадрі під написом
		 * виходило #a6a6a6, тобто 2.44 (`galaxy-theme-colors`, 2026-09-16).
		 * Тепер під самим написом тло майже непрозоре, а прозорість набирається
		 * вище, де тексту вже немає.
		 */
		/*
		 * СУЦІЛЬНА плашка, а не градієнт, і це третя спроба — попередні дві
		 * лагодили симптом. Градієнт прозорий за визначенням, тож контраст під
		 * написом залежить від КАДРУ: на темному постері 12, на світлому 2.4.
		 * Два ущільнення поспіль (0.6 → 0.7 → 0.88) дали 3.97 — тобто крива
		 * підбиралася під один знімок і ламалася на іншому.
		 *
		 * Непрозорість не залежить ні від кадру, ні від теми: білий на #3d3d3d
		 * це 9.7 скрізь і завжди.
		 */
		background: rgba(0, 0, 0, 0.76);
	}

	@media (prefers-reduced-motion: reduce) {
		.preview,
		.preview__play {
			transition: none;
		}
		.preview:hover,
		.preview:hover .preview__play {
			transform: none;
		}
	}
</style>
