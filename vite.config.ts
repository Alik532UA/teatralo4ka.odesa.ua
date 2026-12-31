import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import kitConfig from './kit.config.js';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
	plugins: [sveltekit(kitConfig)],

	/**
	 * Номер збірки — константою на етапі збірки, а не читанням файла в рантаймі.
	 *
	 * `static/app-version.json` уже є, але його призначення інше: `version.ts`
	 * ТЯГНЕ його по мережі, щоб порівняти з тим, що лежить у сховищі, і виявити нову
	 * збірку. Табло версії має показати номер одразу, ще до будь-якої мережі — і
	 * показати саме той, з якого зібрана сторінка, а не той, що на сервері.
	 *
	 * Обидва числа походять із `package.json`, тож розійтися вони не можуть:
	 * `app-version.json` пише `prebuild` із того самого поля.
	 */
	define: {
		__APP_VERSION__: JSON.stringify(pkg.version),
	},

	/**
	 * Рушій регулярних виразів Firestore, якого сайт не кличе, — 38 КБ brotli.
	 * Розбір — у докблоці заглушки.
	 */
	resolve: {
		alias: [
			{
				find: /^re2js$/,
				replacement: fileURLToPath(new URL('./src/stubs/re2js.ts', import.meta.url)),
			},
		],
	},

	/**
	 * Збірка Vite 8 на Rolldown / Oxc.
	 *
	 * Раніше тут стояв `optimizeDeps.esbuildOptions: { sourcemap: false }` для
	 * `tiptap-markdown`, але у Vite 8 оптимізатор працює на Rolldown без esbuild.
	 */
	build: {
		rolldownOptions: {
			output: {
				manualChunks: (id) => {
					/*
					 * SDK бази — ОДНИМ чанком, і це не косметика розкладки.
					 *
					 * Відколи публічні сторінки беруть його `await import()`, а сторінки
					 * адмінки — звичайним імпортом, Rollup побачив два різні шляхи до
					 * того самого пакета й зробив дві копії: заміряно 2026-09-10, увесь
					 * клієнтський JS 723 → 753 КБ, тобто +30 КБ дублювання рівно там, де
					 * ми щойно виграли 95 КБ на критичному шляху. Явний чанк лишає одну
					 * копію; на те, що головна її не тягне, це не впливає — вона
					 * приходить динамічним імпортом і після першого кадру.
					 */
					if (
						id.includes('node_modules/@firebase/functions') ||
						id.includes('node_modules/firebase/functions') ||
						id.includes('node_modules/@firebase/app-check') ||
						id.includes('node_modules/firebase/app-check')
					)
						return 'firebase-ratings';
					if (id.includes('node_modules/@firebase/') || id.includes('node_modules/firebase/'))
						return 'firebase';
					if (id.includes('node_modules/svelte/')) return 'svelte';
					if (id.includes('node_modules/svelte-i18n/')) return 'i18n';
					if (id.includes('node_modules/zod/')) return 'validation';
				},
			},
		},
		minify: 'oxc',
		cssCodeSplit: true,
		chunkSizeWarningLimit: 500,
	},
});
