<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import InputTools from '#lib/components/ui/InputTools.svelte';
	import type { ContentFormat, ContentType, DateMode } from '#lib/services/articles';
	import { Timestamp } from 'firebase/firestore';
	import { generateSlug } from '#lib/services/admin-articles';
	import { ARTICLE_CATEGORIES } from '#lib/config/categories';
	import {
		CATEGORY_NONE,
		datePresetValue,
		formatCategory,
		formatDateInput,
		isImageUrlValid,
		parseCategory,
		sanitizeSlug,
		validateForm,
		type DatePreset
	} from '#lib/utils/articleForm';
	import RichTextEditor from '#lib/components/ui/RichTextEditor.svelte';
	import ArticlePreviewCard from '#lib/components/admin/ArticlePreviewCard.svelte';
	import ArticleCategoryPicker from '#lib/components/admin/ArticleCategoryPicker.svelte';
	import { toast } from '#lib/controllers/toast.svelte';
	import { resolve } from '$app/paths';
	import { t, locale } from 'svelte-i18n';
	import { get } from 'svelte/store';
	import { ArrowLeft, Play, Save } from '@lucide/svelte';
	import { parseVideoUrl } from '#lib/utils/videoEmbed';
	import {
		Languages, EyeOff, CheckCircle2, XCircle,
		Settings, LayoutPanelTop, FilePlus, FileEdit,
		FileDown, Paperclip, Info, AlertTriangle,
		FileText, Globe, Folder
	} from '@lucide/svelte';

	import ArticleMediaEditor from '#lib/components/admin/ArticleMediaEditor.svelte';
	import {
		coverOf,
		DEFAULT_MEDIA_SHAPE,
		legacyMedia,
		type ArticleMediaItem,
		type MediaLayout,
		type MediaShape
	} from '#lib/utils/articleMedia';

	export interface ArticleFormData {
		contentType: ContentType;
		/** Пропорція плиток медіа на сторінці статті. */
		mediaShape: MediaShape;
		/** Стовпець плиток збоку від тексту або все одне за одним. */
		mediaLayout: MediaLayout;
		category: string;
		slug: string;
		dateMode: DateMode;
		customDate: Timestamp | null;
		sortOrder?: number;
		translations: {
			uk: { title: string; content: string; excerpt: string; isPublished: boolean; coverUrl: string; videoUrl: string; contentFormat: ContentFormat; externalUrl: string; media: ArticleMediaItem[] };
			en: { title: string; content: string; excerpt: string; isPublished: boolean; coverUrl: string; videoUrl: string; contentFormat: ContentFormat; externalUrl: string; media: ArticleMediaItem[] };
		};
	}

	interface Props {
		mode: 'create' | 'edit';
		formId: string;
		submitting: boolean;
		contentType?: ContentType;
		createdAtDate?: Date | null;
		updatedAtDate?: Date | null;
		initialCategory?: string;
		initialSlug?: string;
		initialDateMode?: DateMode;
		initialCustomDateStr?: string;
		initialSortOrder?: number;
		initialMedia?: ArticleMediaItem[];
		initialMediaShape?: MediaShape;
		initialMediaLayout?: MediaLayout;
		initialDifferentCovers?: boolean;
		initialDifferentVideos?: boolean;
		initialDifferentExternalUrls?: boolean;
		initialTranslations?: {
			uk?: Partial<{ title: string; content: string; excerpt: string; isPublished: boolean; coverUrl: string; videoUrl: string; contentFormat: ContentFormat; externalUrl: string }>;
			en?: Partial<{ title: string; content: string; excerpt: string; isPublished: boolean; coverUrl: string; videoUrl: string; contentFormat: ContentFormat; externalUrl: string }>;
		};
		onsubmit: (data: ArticleFormData) => void;
	}

	let {
		mode,
		formId,
		submitting,
		contentType = 'article',
		createdAtDate = null,
		updatedAtDate = null,
		initialCategory = 'news',
		initialMedia = [],
		initialMediaShape = DEFAULT_MEDIA_SHAPE,
		initialMediaLayout = 'column' as MediaLayout,
		initialSlug = '',
		initialDateMode = 'createdAt' as DateMode,
		initialCustomDateStr = new Date().toISOString().split('T')[0],
		initialSortOrder,
		initialDifferentCovers = false,
		initialDifferentVideos = false,
		initialDifferentExternalUrls = false,
		initialTranslations,
		onsubmit,
	}: Props = $props();

	/**
	 * ЧЕРНЕТКА ФОРМИ — чому нижче всюди `untrack`, а не просто проп.
	 *
	 * Пропси `initial*` задають **лише початкове** значення. Далі поле належить
	 * користувачеві: подальші зміни пропа згори НЕ мають затирати набране, бо
	 * інакше будь-який перерендер батька стирає незбережену правку. Ні сам проп,
	 * ні `$derived` тут не підходять — обидва незмінні, а поле редагується.
	 *
	 * `untrack` робить цей намір явним. Раніше на кожному рядку стояв голий
	 * `// svelte-ignore state_referenced_locally` без жодного слова про причину —
	 * тринадцять штук, і за кодом не можна було відрізнити навмисну чернетку від
	 * забутої синхронізації. Попередження компілятора було справедливим: наміру
	 * справді не було видно.
	 *
	 * Скидання чернетки — тільки перемонтуванням форми при переході на інший
	 * запис, а не ефектом: `$effect`, що пише `draft = initial`, повернув би ту
	 * саму втрату правок з іншого боку.
	 *
	 * SVELTE-CORE-v9 § 1.10.
	 */

	/** Похідне від пропа, а не чернетка: `tp` ніде не присвоюється. */
	const tp = $derived(mode === 'create' ? 'admin-article-new' : 'admin-article-edit');

	let selectedType = $state<ContentType>(untrack(() => contentType));

	function handleTypeChange(newType: ContentType) {
		if (newType === selectedType) return;
		selectedType = newType;
		// Auto-adjust defaults when switching type
		if (newType === 'article') {
			if (!category) { categorySelection = 'news'; }
			if (dateMode === 'hidden') { dateMode = 'createdAt'; }
		} else {
			if (category === 'news' || categorySelection === 'news') { categorySelection = CATEGORY_NONE; }
			dateMode = 'hidden';
		}
	}

	/** Розкладається один раз, щоб засіяти стан випадайки нижче — теж чернетка. */
	const initialParsed = untrack(() =>
		parseCategory(initialCategory, Object.keys(ARTICLE_CATEGORIES))
	);
	let categorySelection = $state<string>(initialParsed.selection);
	let customCategoryUk = $state(initialParsed.customUk);
	let customCategoryEn = $state(initialParsed.customEn);

	/**
	 * Значення категорії — ПОХІДНЕ від стану випадайки, а не окремий стан.
	 *
	 * Раніше це були `$state` плюс `$effect`, який його переписував. Через це
	 * завантаження чернетки з файлу лише виглядало робочим: воно присвоювало
	 * `category` напряму, випадайка лишалася зі старим значенням, і перший же
	 * дотик до неї повертав стару категорію. Тепер чернетка розкладається
	 * `parseCategory` у стан випадайки, а `category` рахується з нього.
	 */
	const category = $derived(
		formatCategory({ selection: categorySelection, customUk: customCategoryUk, customEn: customCategoryEn })
	);

	// Firestore rule limits — must stay in sync with firestore.rules
	const CUSTOM_DATE_MIN = '1990-01-01';
	// Обчислюється один раз при завантаженні модуля; SvelteDate потрібен лише
	// там, де дату треба перемальовувати.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const CUSTOM_DATE_MAX = (() => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d.toISOString().split('T')[0]; })();
	const MAX_TITLE_LEN = 150;
	const MAX_CONTENT_LEN = 50000;
	const MAX_CATEGORY_LEN = 50;
	const MAX_COVER_URL_LEN = 2048;
	const MAX_SLUG_LEN = 100;

	let dateMode = $state<DateMode>(untrack(() => initialDateMode));
	let customDateStr = $state(untrack(() => initialCustomDateStr));
	let sortOrderStr = $state(untrack(() => (initialSortOrder != null ? String(initialSortOrder) : '')));
	let differentCovers = $state(untrack(() => initialDifferentCovers));
	let differentVideos = $state(untrack(() => initialDifferentVideos));
	let differentExternalUrls = $state(untrack(() => initialDifferentExternalUrls));
	let titleEl = $state<HTMLInputElement | null>(null);
	let coverSharedEl = $state<HTMLInputElement | null>(null);
	let extSharedEl = $state<HTMLInputElement | null>(null);
	let videoLangEl = $state<Record<'uk' | 'en', HTMLInputElement | null>>({ uk: null, en: null });
	let coverLangEl = $state<Record<'uk' | 'en', HTMLInputElement | null>>({ uk: null, en: null });
	let excerptLangEl = $state<Record<'uk' | 'en', HTMLTextAreaElement | null>>({ uk: null, en: null });
	/** Посилання на поля по мовах: одне поле на мову, тож і посилань два. */
	let extLangEl = $state<Record<'uk' | 'en', HTMLInputElement | null>>({ uk: null, en: null });
	let slugEl = $state<HTMLInputElement | null>(null);
	let showUploadInfo = $state(false);
	let slug = $state(untrack(() => initialSlug));
	let activeLang = $state<'uk' | 'en'>('uk');

	/**
	 * Медіа статті — ОДИН перелік на обидві мови.
	 *
	 * Схема тримає його в перекладі (поруч із обкладинкою), але редагується він
	 * один: знімок не залежить від мови, і два різні переліки означали б, що
	 * сторінка виглядає по-різному без жодної причини. Підпис відрізнявся б —
	 * але його ніхто не просив, а зайве поле в формі коштує дорожче.
	 *
	 * Порожній перелік у наявної статті заповнюється зі СТАРИХ полів: інакше,
	 * відкривши давню новину, автор побачив би порожньо там, де обкладинка є.
	 */
	let mediaItems = $state<ArticleMediaItem[]>(
		untrack(() =>
			initialMedia.length
				? initialMedia.map((m) => ({ ...m }))
				: legacyMedia(initialTranslations?.uk?.coverUrl, initialTranslations?.uk?.videoUrl)
		)
	);
	let mediaShape = $state<MediaShape>(untrack(() => initialMediaShape));
	let mediaLayout = $state<MediaLayout>(untrack(() => initialMediaLayout));

	let translations = $state(
		untrack(() => ({
			uk: { title: '', content: '', excerpt: '', isPublished: mode === 'create', coverUrl: '', videoUrl: '', contentFormat: 'markdown' as ContentFormat, externalUrl: '', media: [] as ArticleMediaItem[], ...initialTranslations?.uk },
			en: { title: '', content: '', excerpt: '', isPublished: false, coverUrl: '', videoUrl: '', contentFormat: 'markdown' as ContentFormat, externalUrl: '', media: [] as ArticleMediaItem[], ...initialTranslations?.en },
		}))
	);

	let useCustomExcerpt = $state(
		untrack(() => !!((initialTranslations?.uk?.excerpt || '').trim() || (initialTranslations?.en?.excerpt || '').trim()))
	);

	let useExternalUrl = $state(
		untrack(() => !!((initialTranslations?.uk?.externalUrl || '').trim() || (initialTranslations?.en?.externalUrl || '').trim()))
	);

	// Auto-fill slug from EN title — only for create mode, only while slug is still empty
	$effect(() => {
		if (mode !== 'create') return;
		const enTitle = translations.en.title;
		if (!slug && enTitle) slug = generateSlug(enTitle);
	});

	let slugForbiddenWarning = $state('');
	let _slugWarnTimer: ReturnType<typeof setTimeout> | null = null;

	onDestroy(() => {
		if (_slugWarnTimer) clearTimeout(_slugWarnTimer);
	});

	function handleSlugInput(e: Event) {
		const input = e.target as HTMLInputElement;
		const result = sanitizeSlug({
			raw: input.value,
			cursor: input.selectionStart ?? input.value.length
		});

		slug = result.slug;
		input.value = result.slug;
		// Курсор повертається на місце вручну: присвоєння value скидає його
		// в кінець, і редагувати slug посеред тексту стало б неможливо.
		input.setSelectionRange(result.cursor, result.cursor);

		if (result.hasForbidden) {
			if (_slugWarnTimer) clearTimeout(_slugWarnTimer);
			slugForbiddenWarning = $t('editor.slugForbidden');
			_slugWarnTimer = setTimeout(() => { slugForbiddenWarning = ''; }, 3000);
		}
	}

	$effect(() => {
		if (!differentCovers && translations.uk.coverUrl !== translations.en.coverUrl) {
			translations.en.coverUrl = translations.uk.coverUrl;
		}
	});

	$effect(() => {
		if (!differentVideos && translations.uk.videoUrl !== translations.en.videoUrl) {
			translations.en.videoUrl = translations.uk.videoUrl;
		}
	});

	$effect(() => {
		if (!differentExternalUrls && translations.uk.externalUrl !== translations.en.externalUrl) {
			translations.en.externalUrl = translations.uk.externalUrl;
		}
	});

	function handleCoverInput(val: string, lang: 'uk' | 'en') {
		translations[lang].coverUrl = val;
		if (!differentCovers) {
			translations.uk.coverUrl = val;
			translations.en.coverUrl = val;
		}
	}

	function handleVideoInput(val: string, lang: 'uk' | 'en') {
		translations[lang].videoUrl = val;
		if (!differentVideos) {
			translations.uk.videoUrl = val;
			translations.en.videoUrl = val;
		}
	}

	function handleExternalUrlInput(val: string, lang: 'uk' | 'en') {
		translations[lang].externalUrl = val;
		if (!differentExternalUrls) {
			translations.uk.externalUrl = val;
			translations.en.externalUrl = val;
		}
	}

	function getDisplayDateValue(): string {
		if (dateMode === 'custom') return customDateStr;
		if (mode === 'edit') {
			return dateMode === 'createdAt' ? formatDateInput(createdAtDate) : formatDateInput(updatedAtDate);
		}
		return new Date().toISOString().split('T')[0];
	}

	function setDatePreset(preset: DatePreset) {
		const value = datePresetValue(preset, {
			createdAt: createdAtDate,
			updatedAt: updatedAtDate,
			today: new Date()
		});
		// null означає «дати немає» — це окремий режим, а не «сьогодні».
		if (value === null) { dateMode = 'hidden'; return; }
		dateMode = 'custom';
		customDateStr = value;
	}

	function handleFormSubmit(e: Event) {
		e.preventDefault();

		// Перевірка повертає ОПИС проблеми, а текст добирається тут: так сама
		// перевірка лишається без залежностей від i18n і піддається тестам.
		const problem = validateForm(
			{ dateMode, customDateStr, category, translations },
			{
				dateMin: CUSTOM_DATE_MIN,
				dateMax: CUSTOM_DATE_MAX,
				maxCategoryLength: MAX_CATEGORY_LEN,
				maxTitleLength: MAX_TITLE_LEN,
				maxContentLength: MAX_CONTENT_LEN
			}
		);

		if (problem) {
			const locale2 = $locale === 'en' ? 'en-US' : 'uk-UA';
			switch (problem.kind) {
				case 'dateRange':
					toast.error($t('editor.validationDateRange', { values: { maxDate: new Date(CUSTOM_DATE_MAX).toLocaleDateString(locale2) } }));
					break;
				case 'categoryLength':
					toast.error($t('editor.validationCategoryLength', { values: { max: MAX_CATEGORY_LEN, current: problem.current } }));
					break;
				case 'titleLength':
					toast.error($t('editor.validationTitleLength', { values: { lang: problem.lang.toUpperCase(), max: MAX_TITLE_LEN } }));
					break;
				case 'contentLength':
					toast.error($t('editor.validationContentLength', { values: { lang: problem.lang.toUpperCase(), max: MAX_CONTENT_LEN.toLocaleString(locale2) } }));
					break;
			}
			return;
		}

		const customDate = dateMode === 'custom' ? Timestamp.fromDate(new Date(customDateStr)) : null;
		const sortOrder = sortOrderStr.trim() !== '' ? parseInt(sortOrderStr, 10) : undefined;
		/*
		 * Старі поля лишаються ЗАПОВНЕНИМИ, і це не данина сумісності заради
		 * сумісності. `coverUrl` читають картка переліку, сповіщення про гарячу
		 * новину й списки адмінки — усі вони знають про одну обкладинку. Тому
		 * перше фото переліку й перше відео дублюються туди: перелік — джерело
		 * правди для СТОРІНКИ, старі поля — для тих, хто досі бачить одне.
		 */
		const медіа = mediaItems.filter((m) => m.url.trim() !== '').map((m) => ({ ...m }));
		const обкладинка = coverOf(медіа)?.url ?? '';
		const запис = медіа.find((m) => m.kind === 'video')?.url ?? '';
		for (const мова of ['uk', 'en'] as const) {
			translations[мова].media = медіа.map((m) => ({ ...m }));
			translations[мова].coverUrl = обкладинка;
			translations[мова].videoUrl = запис;
		}

		onsubmit({
			contentType: selectedType,
			category,
			slug,
			dateMode,
			customDate,
			sortOrder,
			mediaShape,
			mediaLayout,
			translations
		});
	}

	function saveDraftToFile() {
		const draftData = {
			category, dateMode, customDateStr, differentCovers, differentVideos, translations,
			version: '1.0', exportedAt: new Date().toISOString()
		};
		const blob = new Blob([JSON.stringify(draftData, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		const safeTitle = translations.uk.title.slice(0, 30).replace(/[^a-z0-9а-яіїє]/gi, '_') || 'draft';
		const prefix = mode === 'create' ? 'article_draft' : 'article_edit_draft';
		a.href = url;
		a.download = `${prefix}_${safeTitle}_${new Date().toISOString().split('T')[0]}.json`;
		a.click();
		URL.revokeObjectURL(url);
		toast.success(get(t)('admin.editor.saveDraftFile'));
	}

	function loadDraftFromFile(e: Event) {
		const files = (e.target as HTMLInputElement).files;
		if (!files || files.length === 0) return;
		let loaded = 0;
		let failed = 0;
		for (const file of files) {
			const reader = new FileReader();
			reader.onload = (event) => {
				try {
					const data = JSON.parse(event.target?.result as string);
					if (data.category) {
						const parsed = parseCategory(data.category, Object.keys(ARTICLE_CATEGORIES));
						categorySelection = parsed.selection;
						customCategoryUk = parsed.customUk;
						customCategoryEn = parsed.customEn;
					}
					dateMode = data.dateMode || dateMode;
					customDateStr = data.customDateStr || customDateStr;
					differentCovers = data.differentCovers || false;
					differentVideos = data.differentVideos || false;
					if (data.translations) {
						translations = {
							uk: { ...translations.uk, ...data.translations.uk },
							en: { ...translations.en, ...data.translations.en }
						};
					}
					loaded++;
				} catch {
					failed++;
				}
				if (loaded + failed === files.length) {
					if (loaded > 0) toast.success(get(t)('admin.editor.loadDraftFile'));
					if (failed > 0) toast.error(get(t)('admin.editor.draftFileError'));
				}
			};
			reader.readAsText(file);
		}
		(e.target as HTMLInputElement).value = '';
	}
</script>

{#if showUploadInfo}
	<div class="modal-overlay" style="z-index: 11000;" onclick={() => showUploadInfo = false} role="presentation">
		<div class="modal-content" style="max-width: 600px;" onclick={(e) => e.stopPropagation()} role="presentation">
			<div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.5rem;">
				<h3 style="margin: 0;">{$t('admin.editor.uploadInstructionTitle')}</h3>
				<button class="btn btn-sm btn-outline" aria-label={$t('common.closeModal')} onclick={() => showUploadInfo = false}><XCircle size={20} /></button>
			</div>
			<div style="display: flex; flex-direction: column; gap: 1rem; font-size: 0.95rem; line-height: 1.6;">
				<p>{$t('admin.editor.uploadInstructionText')}</p>
				<a href="https://freeimage.host/" target="_blank" rel="noopener noreferrer" style="color: var(--color-ocean); font-weight: 700; text-decoration: underline;">https://freeimage.host/</a>
				<div style="background: rgba(0,0,0,0.03); padding: 1.25rem; border-radius: 16px; border-left: 4px solid var(--color-golden);">
					<p style="margin-bottom: 0.5rem;">{$t('admin.editor.uploadStep1')}</p>
					<p style="margin-bottom: 0.5rem;">{$t('admin.editor.uploadStep2')}</p>
					<p style="margin-bottom: 0.5rem; font-weight: 700; color: #e11d48;">{$t('admin.editor.uploadStep3')}</p>
					<p style="margin: 0;">{$t('admin.editor.uploadStep4')}</p>
				</div>
			</div>
			<div style="margin-top: 2rem; display: flex; justify-content: flex-end;">
				<button class="btn btn-primary" onclick={() => showUploadInfo = false}>{$t('editor.understood')}</button>
			</div>
		</div>
	</div>
{/if}

<section class="admin-article-form container" style="padding: 120px 24px 80px;">
	<div class="af-header">
		<div class="af-title-group">
			<a href={resolve('/admin/content')} class="af-back-btn" title={$t('admin.editor.backToList')}>
				<ArrowLeft size={20} aria-hidden="true" />
			</a>
			<h1 class="af-title">
				{mode === 'create' ? $t('admin.editor.newTitle') : $t('admin.editor.editTitle')}
			</h1>
		</div>
		<div class="af-actions">
			<button type="button" class="af-icon-btn" onclick={saveDraftToFile} title={$t('admin.editor.saveDraftFile')}>
				<FileDown size={18} />
			</button>
			<label class="af-icon-btn" style="cursor: pointer;" title={$t('admin.editor.loadDraftFile')}>
				<Paperclip size={18} />
				<input type="file" accept=".json" multiple onchange={loadDraftFromFile} style="display: none;" />
			</label>
			<button type="submit" form={formId} disabled={submitting} class="af-submit-btn" data-testid="{tp}-submit-btn">
				<Save size={17} aria-hidden="true" />
				{submitting
					? (mode === 'create' ? $t('admin.editor.saving') : $t('admin.editor.updating'))
					: (mode === 'create' ? $t('admin.editor.saveBtn') : $t('admin.editor.updateBtn'))
				}
			</button>
		</div>
	</div>

	<form id={formId} onsubmit={handleFormSubmit} style="display: flex; flex-direction: column; gap: 2rem;">
		<!-- Settings Card -->
		<div class="admin-card" style="padding: 2.5rem; border-radius: 32px; background: var(--bg-card); box-shadow: 0 10px 40px rgba(0,0,0,0.03); border: var(--hairline-width) solid rgba(0,0,0,0.05);" data-testid="{tp}-settings-card">
			<div style="display: flex; align-items: center; gap: 0.75rem; color: var(--text-title); margin-bottom: 2rem; border-bottom: 1px solid rgba(0,0,0,0.05); padding-bottom: 1rem;">
				<Settings size={22} />
				<h2 style="margin: 0; font-size: 1.5rem;">{$t('admin.editor.settingsSection')}</h2>
			</div>

			<!-- Content Type Selector -->
			<div class="af-type-selector" data-testid="{tp}-type-fieldset">
				<span class="form-label">{$t('admin.editor.contentType')}</span>
				<div class="mode-toggle-group">
					<button type="button" class="mode-btn" class:active={selectedType === 'article'} onclick={() => handleTypeChange('article')} data-testid="{tp}-type-option-article">
						<FileText size={16} />
						{$t('admin.content.typeArticleSingular')}
					</button>
					<button type="button" class="mode-btn" class:active={selectedType === 'page'} onclick={() => handleTypeChange('page')} data-testid="{tp}-type-option-page">
						<Globe size={16} />
						{$t('admin.content.typePageSingular')}
					</button>
					<button type="button" class="mode-btn" class:active={selectedType === 'page_project'} onclick={() => handleTypeChange('page_project')} data-testid="{tp}-type-option-project">
						<Folder size={16} />
						{$t('admin.content.typeProjectSingular')}
					</button>
				</div>
			</div>

			<!-- min() у minmax: гола довжина була б підлогою колонки, а не порогом переносу -->
			<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap: 2rem; margin-bottom: 2.5rem;">
				<div class="form-group">
					<span class="form-label">{$t('admin.editor.category')}</span>
					<ArticleCategoryPicker
						bind:selection={categorySelection}
						bind:customUk={customCategoryUk}
						bind:customEn={customCategoryEn}
						testPrefix={tp}
					/>
				</div>

				<div class="form-group" style="grid-column: span 2;">
					<label class="form-label" for="customDate" style="margin-bottom: 0.75rem;">{$t('admin.editor.displayDate')}</label>
					<div style="display: flex; flex-direction: column; gap: 1rem;">
						<div class="mode-toggle-group date-toggle-group">
							<button type="button" class="mode-btn" class:active={dateMode === 'hidden'} onclick={() => setDatePreset('hidden')}>
								{$t('admin.editor.dateHidden')}
							</button>
							<button type="button" class="mode-btn" onclick={() => setDatePreset('today')}>
								{$t('admin.editor.dateToday')}
							</button>
							<button type="button" class="mode-btn" class:active={dateMode === 'createdAt'} onclick={() => setDatePreset('createdAt')}>
								{$t('admin.editor.dateCreatedAt')}
							</button>
							<button type="button" class="mode-btn" class:active={dateMode === 'updatedAt'} onclick={() => setDatePreset('updatedAt')}>
								{$t('admin.editor.dateUpdatedAt')}
							</button>
						</div>
						
						<input
							type="date"
							id="customDate"
							value={getDisplayDateValue()}
							min={CUSTOM_DATE_MIN}
							max={CUSTOM_DATE_MAX}
							oninput={(e) => {
								dateMode = 'custom';
								customDateStr = e.currentTarget.value;
							}}
							class="form-input"
							style="max-width: 200px; opacity: {dateMode === 'hidden' ? 0.5 : 1}"
							data-testid="{tp}-custom-date-input"
						/>
					</div>
				</div>
			</div>

			<!-- Sort Order Section (projects only) -->
			{#if selectedType === 'page_project'}
				<div style="margin-bottom: 2.5rem; padding: 1.5rem; border-radius: 24px; background: rgba(0,0,0,0.02); border: var(--hairline-width) dashed rgba(0,0,0,0.1);" data-testid="{tp}-sort-order-section">
					<div style="display: flex; align-items: center; gap: 0.5rem; font-weight: 700; color: var(--text-title); margin-bottom: 1rem;">
						{$t('admin.editor.sortOrderSection')}
					</div>
					<div class="form-group" style="margin: 0;">
						<label class="form-label" for="sort-order">{$t('admin.editor.sortOrderLabel')}</label>
						<input
							type="number"
							id="sort-order"
							bind:value={sortOrderStr}
							placeholder="0"
							min="0"
							step="1"
							class="form-input"
							style="max-width: 120px;"
							data-testid="{tp}-sort-order-input"
						/>
						<p style="font-size: 0.75rem; opacity: 0.6; margin-top: 0.5rem;">{$t('admin.editor.sortOrderHint')}</p>
					</div>
				</div>
			{/if}

			<!-- Slug Section -->
			<div style="margin-bottom: 2.5rem; padding: 1.5rem; border-radius: 24px; background: rgba(0,0,0,0.02); border: var(--hairline-width) dashed rgba(0,0,0,0.1);" data-testid="{tp}-slug-section">
				<div style="display: flex; align-items: center; gap: 0.5rem; font-weight: 700; color: var(--text-title); margin-bottom: 1rem;">
					{$t('admin.editor.slugSection')}
				</div>
				<div class="form-group">
					<label class="form-label" for="article-slug">{$t('admin.editor.slugLabel')}</label>
					<div class="has-input-tools">
						<input
							type="text"
							id="article-slug"
							bind:this={slugEl}
							value={slug}
							placeholder="winter_gala_concert"
							maxlength={MAX_SLUG_LEN}
							class="form-input"
							oninput={handleSlugInput}
							data-testid="{tp}-slug-input"
						/>
						<!--
							Слуг має власний обробник введення (`handleSlugInput` міняє
							роздільники), тому вставка й очищення йдуть НЕ через `bind:value`,
							а через те саме поле — інакше значення розійшлося б із тим, що
							бачить обробник.
						-->
						<InputTools
							value={slug}
							input={slugEl}
							overlay
							scope="{tp}-slug"
							fieldLabel={$t('admin.editor.slugLabel')}
							onchange={(v) => (slug = sanitizeSlug({ raw: v, cursor: v.length }).slug)}
						/>
					</div>
					{#if slugForbiddenWarning}
						<p style="font-size: 0.75rem; color: #e11d48; margin-top: 0.35rem;">{slugForbiddenWarning}</p>
					{:else}
						<p style="font-size: 0.75rem; opacity: 0.55; margin-top: 0.35rem;">{$t('admin.editor.slugHint')}</p>
					{/if}
				</div>
			</div>

			<!-- Cover Image Section -->
			<div style="margin-bottom: 2.5rem; padding: 1.5rem; border-radius: 24px; background: rgba(0,0,0,0.02); border: var(--hairline-width) dashed rgba(0,0,0,0.1);" data-testid="{tp}-cover-section">
				<div class="cover-section-hd">
					<div style="display: flex; align-items: center; gap: 0.5rem; font-weight: 700; color: var(--text-title);">
						<LayoutPanelTop size={18} />
						{$t('admin.editor.coverSection')}
					</div>
					<div class="cover-actions">
						<button
							type="button"
							class="btn btn-sm btn-outline"
							onclick={() => showUploadInfo = true}
							style="font-size: 0.75rem; padding: 0.4rem 0.8rem;"
							data-testid="{tp}-upload-info-btn"
						>
							<Info size={14} style="margin-right: 0.25rem;" />
							{$t('admin.editor.uploadFromDevice')}
						</button>
						<button
							type="button"
							class="btn btn-sm {differentCovers ? 'btn-primary' : 'btn-outline'}"
							onclick={() => differentCovers = !differentCovers}
							style="font-size: 0.75rem; padding: 0.4rem 0.8rem;"
							data-testid="{tp}-toggle-diff-covers-btn"
						>
							{differentCovers ? $t('admin.editor.coverShared') : $t('admin.editor.coverDifferent')}
						</button>
					</div>
				</div>

				<div style="display: grid; grid-template-columns: {differentCovers ? '1fr 1fr' : '1fr'}; gap: 2rem;">
					{#if !differentCovers}
						<div class="form-group">
							<div style="display: flex; gap: 1.5rem; align-items: flex-start;">
								<div style="flex: 1; position: relative;" class="has-input-tools">
									<input
										type="url"
										bind:this={coverSharedEl}
										placeholder="https://example.com/image.jpg"
										maxlength={MAX_COVER_URL_LEN}
										class="form-input"
										class:input-error={!isImageUrlValid(translations.uk.coverUrl)}
										value={translations.uk.coverUrl}
										oninput={(e) => handleCoverInput(e.currentTarget.value, 'uk')}
										data-testid="{tp}-cover-url-input-shared"
									/>
									<!--
										Попередження і кнопки — В ОДНОМУ ряду, а не двома накладками.

										Кожен окремо позиціонований елемент у правому кутку мусив би
										знати, скільки місця займає інший. А кнопок тут від однієї до
										трьох, залежно від того, чи є в полі текст, — тобто правильного
										сталого зсуву не існує. У спільному ряду їх розводить флекс.
									-->
									<div class="url-field-overlays">
										{#if !isImageUrlValid(translations.uk.coverUrl)}
											<button
												type="button"
												onclick={() => showUploadInfo = true}
												class="url-warning-btn"
												title={$t('admin.editor.urlWarning')}
											>
												<AlertTriangle size={18} />
											</button>
										{/if}
										<InputTools
											value={translations.uk.coverUrl}
											input={coverSharedEl}
											scope="{tp}-cover-url-shared"
											fieldLabel={$t('admin.editor.coverLabel')}
											onchange={(v) => handleCoverInput(v, 'uk')}
										/>
									</div>
									<p style="font-size: 0.75rem; opacity: 0.6; margin-top: 0.5rem;">{$t('admin.editor.coverSharedHint')}</p>
								</div>
								{#if translations.uk.coverUrl}
									<div class="cover-preview" style="width: 90px; aspect-ratio: 9/16; border-radius: 12px; overflow: hidden; background: #eee; flex-shrink: 0; box-shadow: var(--shadow-sm);">
										<img src={translations.uk.coverUrl} alt="Preview" style="width: 100%; height: 100%; object-fit: cover;" onload={(e) => (e.currentTarget as HTMLElement).style.display = ''} onerror={(e) => (e.currentTarget as HTMLElement).style.display = 'none'} />
									</div>
								{/if}
							</div>
						</div>
					{:else}
						{#each (['uk', 'en'] as const) as lang (lang)}
							<div class="form-group">
								<label class="form-label" for="cover-{lang}" style="font-size: 0.8rem; opacity: 0.7;">{lang === 'uk' ? $t('admin.editor.ukVersion') : $t('admin.editor.enVersion')}</label>
								<div style="display: flex; gap: 1rem; align-items: flex-start;">
									<div
										style="flex: 1; position: relative; --input-tools-space: calc(0.6rem + 4 * var(--input-tool-size) + 3 * var(--input-tool-gap));"
										class="has-input-tools"
									>
										<input
											type="url"
											id="cover-{lang}"
											bind:this={coverLangEl[lang]}
											placeholder={$t('admin.editor.urlWarning')}
											maxlength={MAX_COVER_URL_LEN}
											class="form-input"
											class:input-error={!isImageUrlValid(translations[lang].coverUrl)}
											bind:value={translations[lang].coverUrl}
											data-testid="{tp}-cover-url-input-{lang}"
										/>
										<!-- Попередження і кнопки одним рядом — див. пояснення до
										     спільної обкладинки вище. -->
										<div class="url-field-overlays">
											{#if !isImageUrlValid(translations[lang].coverUrl)}
												<button
													type="button"
													onclick={() => showUploadInfo = true}
													class="url-warning-btn"
													title={$t('admin.editor.urlWarning')}
												>
													<AlertTriangle size={18} />
												</button>
											{/if}
											<InputTools
												bind:value={translations[lang].coverUrl}
												input={coverLangEl[lang]}
												scope="{tp}-cover-url-{lang}"
												fieldLabel={$t('admin.editor.coverLabel')}
											/>
										</div>
									</div>
									{#if translations[lang].coverUrl}
										<div class="cover-preview" style="width: 70px; aspect-ratio: 9/16; border-radius: 8px; overflow: hidden; background: #eee; flex-shrink: 0;">
											<img src={translations[lang].coverUrl} alt="Preview" style="width: 100%; height: 100%; object-fit: cover;" onload={(e) => (e.currentTarget as HTMLElement).style.display = ''} onerror={(e) => (e.currentTarget as HTMLElement).style.display = 'none'} />
										</div>
									{/if}
								</div>
							</div>
						{/each}
					{/if}
				</div>
			</div>

			<!--
				Відео окремим полем, а не «або зображення, або відео»: у новини
				бувають обидва. Тоді на картці лишається зображення (плюс позначка
				«Відео»), а на сторінці з'являється кнопка перемикання.
			-->
			<div style="display: flex; flex-direction: column; gap: 1rem;" data-testid="{tp}-video-section">
				<div class="cover-header">
					<div style="display: flex; align-items: center; gap: 0.75rem; color: var(--text-title); font-weight: 700; font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.6;">
						<Play size={16} />
						{$t('admin.editor.videoSection')}
					</div>
					<div class="cover-actions">
						<button
							type="button"
							class="btn btn-sm {differentVideos ? 'btn-primary' : 'btn-outline'}"
							onclick={() => differentVideos = !differentVideos}
							style="font-size: 0.75rem; padding: 0.4rem 0.8rem;"
							data-testid="{tp}-toggle-diff-videos-btn"
						>
							{differentVideos ? $t('admin.editor.videoShared') : $t('admin.editor.videoDifferent')}
						</button>
					</div>
				</div>

				<div style="display: grid; grid-template-columns: {differentVideos ? '1fr 1fr' : '1fr'}; gap: 2rem;">
					{#each (differentVideos ? (['uk', 'en'] as const) : (['uk'] as const)) as lang (lang)}
						<div class="form-group">
							{#if differentVideos}
								<label class="form-label" for="video-{lang}" style="font-size: 0.8rem; opacity: 0.7;">
									{lang === 'uk' ? $t('admin.editor.ukVersion') : $t('admin.editor.enVersion')}
								</label>
							{/if}
							<div class="has-input-tools">
								<input
									type="url"
									id="video-{lang}"
									bind:this={videoLangEl[lang]}
									placeholder="https://www.youtube.com/watch?v=..."
									maxlength={MAX_COVER_URL_LEN}
									class="form-input"
									value={translations[lang].videoUrl}
									oninput={(e) => handleVideoInput(e.currentTarget.value, lang)}
									data-testid="{tp}-video-url-input-{lang}"
								/>
								<InputTools
									value={translations[lang].videoUrl}
									input={videoLangEl[lang]}
									overlay
									scope="{tp}-video-url-{lang}"
									fieldLabel={$t('admin.editor.videoLabel')}
									onchange={(v) => handleVideoInput(v, lang)}
								/>
							</div>
							{#if translations[lang].videoUrl.trim() && !parseVideoUrl(translations[lang].videoUrl)}
								<p style="font-size: 0.75rem; color: var(--warning-color); margin-top: 0.5rem;" data-testid="{tp}-video-url-warning-{lang}">
									{$t('admin.editor.videoNotRecognised')}
								</p>
							{:else if translations[lang].videoUrl.trim()}
								<p style="font-size: 0.75rem; opacity: 0.6; margin-top: 0.5rem;">
									{parseVideoUrl(translations[lang].videoUrl)?.platform}
									{#if !parseVideoUrl(translations[lang].videoUrl)?.embeddable}
										— {$t('admin.editor.videoHint')}
									{/if}
								</p>
							{:else}
								<p style="font-size: 0.75rem; opacity: 0.6; margin-top: 0.5rem;">{$t('admin.editor.videoHint')}</p>
							{/if}
						</div>
					{/each}
				</div>
			</div>

			<!--
				МЕДІА НОВИНИ — перелік замість двох полів вище.

				Поля обкладинки й відео лишилися: їх читають картка переліку,
				сповіщення про гарячу новину й списки адмінки. Але заповнює їх
				тепер сам перелік при збереженні — розбір у `handleFormSubmit`.
			-->
			<div style="display: flex; flex-direction: column; gap: 1rem;" data-testid="{tp}-media-section">
				<div style="display: flex; align-items: center; gap: 0.75rem; color: var(--text-title); font-weight: 700; font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.6;">
					<LayoutPanelTop size={18} />
					{$t('admin.editor.mediaTitle')}
				</div>
				<ArticleMediaEditor
					bind:items={mediaItems}
					bind:shape={mediaShape}
					bind:layout={mediaLayout}
					testIdPrefix={tp}
				/>
			</div>

			<!-- Languages & Publication -->
			<div style="display: flex; flex-direction: column; gap: 1rem;" data-testid="{tp}-languages-section">
				<div style="display: flex; align-items: center; gap: 0.75rem; color: var(--text-title); font-weight: 700; font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.6;">
					<Languages size={18} />
					{$t('admin.editor.langStatus')}
				</div>
				<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: 1rem;">
					{#each (['uk', 'en'] as const) as lang (lang)}
						<div
							class="lang-card"
							style="padding: 1.25rem; border-radius: 20px; border: 2px solid {activeLang === lang ? 'var(--color-ocean)' : 'rgba(0,0,0,0.05)'}; background: {activeLang === lang ? 'rgba(0, 119, 190, 0.05)' : 'transparent'}; cursor: pointer; transition: all 0.2s;"
							onclick={() => activeLang = lang}
							onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (activeLang = lang)}
							role="button"
							tabindex="0"
							data-testid="{tp}-lang-card-{lang}"
						>
							<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
								<span style="font-weight: 700; color: var(--text-title);">{lang === 'uk' ? $t('editor.ukLang') : $t('editor.enLang')}</span>
								{#if translations[lang].isPublished}
									<div style="color: #22c55e; display: flex; align-items: center; gap: 0.25rem; font-size: 0.8rem; font-weight: 700;">
										<CheckCircle2 size={16} /> {$t('admin.editor.published')}
									</div>
								{:else}
									<div style="color: #94a3b8; display: flex; align-items: center; gap: 0.25rem; font-size: 0.8rem; font-weight: 700;">
										<EyeOff size={16} /> {$t('admin.editor.draft')}
									</div>
								{/if}
							</div>
							<div style="display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; color: var(--color-dark-text);">
								<span style="opacity: 0.7;">{$t('admin.editor.publishLabel')}</span>
								<label class="switch-label">
									<input
										type="checkbox"
										class="switch-input"
										bind:checked={translations[lang].isPublished}
										data-testid="{tp}-published-checkbox-{lang}"
										onclick={(e) => e.stopPropagation()}
									/>
									<span class="switch-slider"></span>
								</label>
							</div>
						</div>
					{/each}
				</div>
			</div>

			<div class="form-group" style="margin-top: 2.5rem;">
				<label class="form-label" for="article-title">{$t('admin.editor.titleLabel')} ({activeLang === 'uk' ? $t('editor.ukShort') : $t('editor.enShort')})</label>
				<div class="has-input-tools">
					<input type="text" id="article-title" bind:this={titleEl} bind:value={translations[activeLang].title} required maxlength={MAX_TITLE_LEN} class="form-input" placeholder={$t('admin.editor.titlePlaceholder')} data-testid="{tp}-title-input" />
					<InputTools
						bind:value={translations[activeLang].title}
						input={titleEl}
						overlay
						scope="{tp}-title"
						fieldLabel={$t('admin.editor.titleLabel')}
					/>
				</div>
			</div>

			<!-- Excerpt Section -->
			<div style="margin-top: 1.5rem; padding: 1.5rem; border-radius: 24px; background: rgba(0,0,0,0.02); border: var(--hairline-width) dashed rgba(0,0,0,0.1);" data-testid="{tp}-excerpt-section">
				<div style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: {useCustomExcerpt ? '1rem' : '0'};">
					<label class="switch-label" style="margin: 0;">
						<input
							type="checkbox"
							class="switch-input"
							bind:checked={useCustomExcerpt}
							onchange={() => { if (!useCustomExcerpt) { translations.uk.excerpt = ''; translations.en.excerpt = ''; } }}
							data-testid="{tp}-excerpt-toggle"
						/>
						<span class="switch-slider"></span>
					</label>
					<span style="font-weight: 700; color: var(--text-title); font-size: 0.9rem;">{$t('admin.editor.excerptLabel')}</span>
				</div>
				{#if useCustomExcerpt}
					<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
						{#each (['uk', 'en'] as const) as lang (lang)}
							<div class="form-group" style="margin: 0;">
								<!--
									Кнопки — В РЯДКУ З ПІДПИСОМ, а не накладкою в кутку поля.

									Поле багаторядкове: значки в його кутку лягли б на текст, а не
									на порожнє місце. Рядок підпису порожній праворуч і належить
									цьому ж полю, тож кнопки там читаються як його інструменти.
								-->
								<div class="excerpt-label-row has-input-tools">
									<label class="form-label" for="excerpt-{lang}" style="font-size: 0.8rem; opacity: 0.7;">{lang === 'uk' ? $t('admin.editor.ukVersion') : $t('admin.editor.enVersion')}</label>
									<InputTools
										bind:value={translations[lang].excerpt}
										input={excerptLangEl[lang]}
										scope="{tp}-excerpt-{lang}"
										fieldLabel={$t('admin.editor.excerptLabel')}
									/>
								</div>
								<textarea
									id="excerpt-{lang}"
									bind:this={excerptLangEl[lang]}
									bind:value={translations[lang].excerpt}
									maxlength={300}
									rows="3"
									class="form-input"
									placeholder={$t('admin.editor.excerptPlaceholder')}
									style="resize: vertical; min-height: 60px;"
									data-testid="{tp}-excerpt-input-{lang}"
								></textarea>
								<span style="font-size: 0.7rem; opacity: 0.4; margin-top: 0.25rem; display: block;">{translations[lang].excerpt.length}/300</span>
							</div>
						{/each}
					</div>
					<p style="font-size: 0.75rem; opacity: 0.55; margin-top: 0.75rem;">{$t('admin.editor.excerptHint')}</p>
				{/if}
			</div>
		</div>

		<!-- External URL Card -->
		<div class="admin-card" style="padding: 2rem 2.5rem; border-radius: 32px; background: var(--bg-card); box-shadow: 0 10px 40px rgba(0,0,0,0.03); border: var(--hairline-width) solid rgba(0,0,0,0.05);" data-testid="{tp}-external-url-card">
			<div style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1.25rem;">
				<label class="switch-label" style="margin: 0;">
					<input
						type="checkbox"
						class="switch-input"
						checked={useExternalUrl}
						onchange={(e) => {
							useExternalUrl = (e.currentTarget as HTMLInputElement).checked;
							if (!useExternalUrl) {
								translations.uk.externalUrl = '';
								translations.en.externalUrl = '';
							}
						}}
						data-testid="{tp}-external-url-toggle"
					/>
					<span class="switch-slider"></span>
				</label>
				<Globe size={18} style="opacity: 0.7;" />
				<span style="font-weight: 700; color: var(--text-title); font-size: 0.9rem;">{$t('admin.editor.externalUrl')}</span>
				{#if useExternalUrl}
					<div class="external-url-actions" style="margin-left: auto;">
						<button
							type="button"
							class="btn btn-sm {differentExternalUrls ? 'btn-primary' : 'btn-outline'}"
							onclick={() => differentExternalUrls = !differentExternalUrls}
							style="font-size: 0.75rem; padding: 0.4rem 0.8rem;"
							data-testid="{tp}-toggle-diff-external-urls-btn"
						>
							{differentExternalUrls ? $t('admin.editor.externalUrlShared') : $t('admin.editor.externalUrlDifferent')}
						</button>
					</div>
				{/if}
			</div>
			{#if useExternalUrl}
				<div style="display: grid; grid-template-columns: {differentExternalUrls ? '1fr 1fr' : '1fr'}; gap: 2rem;">
					{#if !differentExternalUrls}
						<div class="form-group" style="margin: 0;">
							<div class="has-input-tools">
								<input
									type="url"
									bind:this={extSharedEl}
									placeholder="https://example.com"
									class="form-input"
									value={translations.uk.externalUrl}
									oninput={(e) => handleExternalUrlInput(e.currentTarget.value, 'uk')}
									data-testid="{tp}-external-url-input-shared"
								/>
								<InputTools
									value={translations.uk.externalUrl}
									input={extSharedEl}
									overlay
									scope="{tp}-external-url-shared"
									fieldLabel={$t('admin.editor.externalUrlLabel')}
									onchange={(v) => handleExternalUrlInput(v, 'uk')}
								/>
							</div>
							<p style="font-size: 0.75rem; opacity: 0.6; margin-top: 0.5rem;">{$t('admin.editor.externalUrlHint')}</p>
						</div>
					{:else}
						{#each (['uk', 'en'] as const) as lang (lang)}
							<div class="form-group" style="margin: 0;">
								<label class="form-label" for="external-url-{lang}" style="font-size: 0.8rem; opacity: 0.7;">{lang === 'uk' ? $t('admin.editor.ukVersion') : $t('admin.editor.enVersion')}</label>
								<div class="has-input-tools">
									<input
										type="url"
										id="external-url-{lang}"
										bind:this={extLangEl[lang]}
										placeholder="https://example.com"
										class="form-input"
										bind:value={translations[lang].externalUrl}
										data-testid="{tp}-external-url-input-{lang}"
									/>
									<InputTools
										bind:value={translations[lang].externalUrl}
										input={extLangEl[lang]}
										overlay
										scope="{tp}-external-url-{lang}"
										fieldLabel={$t('admin.editor.externalUrlLabel')}
									/>
								</div>
							</div>
						{/each}
					{/if}
				</div>
			{/if}
		</div>

		<!-- Editor Card (hidden when content is an external URL) -->
		{#if !useExternalUrl}
		<div class="admin-card" style="padding: 2.5rem; border-radius: 32px; background: var(--bg-card); box-shadow: 0 10px 40px rgba(0,0,0,0.03); border: var(--hairline-width) solid rgba(0,0,0,0.05);" data-testid="{tp}-rich-text-editor-container">
			<div style="display: flex; align-items: center; gap: 0.75rem; color: var(--text-title); margin-bottom: 2rem; border-bottom: 1px solid rgba(0,0,0,0.05); padding-bottom: 1rem;">
				{#if mode === 'create'}
					<FilePlus size={22} />
				{:else}
					<FileEdit size={22} />
				{/if}
				<h2 style="margin: 0; font-size: 1.5rem;">{$t('admin.editor.contentLabel')} ({activeLang === 'uk' ? $t('editor.ukShort') : $t('editor.enShort')})</h2>
			</div>
			{#key activeLang}
			<RichTextEditor
				bind:value={translations[activeLang].content}
				onchange={(v: string) => translations[activeLang].content = v}
				initialMode={translations[activeLang].contentFormat === 'html' ? 'html' : 'visual'}
				onmodechange={(mode: string) => {
					translations[activeLang].contentFormat = (mode === 'html' ? 'html' : 'markdown') as ContentFormat;
				}}
				placeholder={$t('admin.editor.contentPlaceholder')}
				data-testid="{tp}-rich-text-editor"
			/>
			{/key}
		</div>
		{/if}

		<!-- Preview Card -->
		<ArticlePreviewCard
			title={translations[activeLang].title}
			content={translations[activeLang].content}
			contentFormat={translations[activeLang].contentFormat}
			externalUrl={translations[activeLang].externalUrl}
			{useExternalUrl}
			isPublished={translations[activeLang].isPublished}
			lang={activeLang}
			testPrefix={tp}
		/>

		<!-- Bottom action row -->
		<div class="bottom-actions-row">
			<div class="bottom-actions-left">
				<button type="button" class="btn btn-outline" onclick={saveDraftToFile} data-testid="{tp}-save-draft-file-btn-bottom">
					<FileDown size={18} style="margin-right: 0.5rem;" />
					{$t('admin.editor.saveDraftFile')}
				</button>
				<label class="btn btn-outline" style="cursor: pointer;" data-testid="{tp}-load-draft-file-btn-bottom">
					<Paperclip size={18} style="margin-right: 0.5rem;" />
					{$t('admin.editor.loadDraftFile')}
					<input type="file" accept=".json" multiple onchange={loadDraftFromFile} style="display: none;" />
				</label>
			</div>
			<button type="submit" disabled={submitting} class="btn btn-primary btn-large bottom-submit-btn" data-testid="{tp}-submit-btn-bottom">
				{submitting
					? (mode === 'create' ? $t('admin.editor.saving') : $t('admin.editor.updating'))
					: (mode === 'create' ? $t('admin.editor.saveBtn') : $t('admin.editor.updateBtn'))
				}
			</button>
		</div>
	</form>
</section>

<style>
	/* Підпис ліворуч, кнопки праворуч — рядок над полем опису. */
	.excerpt-label-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	/*
	 * Ряд накладок у правому кутку поля: попередження й кнопки вводу.
	 *
	 * `top: var(--input-tool-size)` — половина висоти ПОЛЯ, а не обгортки. Під
	 * полем лежить ще підказка, тож `top: 50%` центрував би ряд по обох разом і
	 * зсував би значки вниз — саме це й було видно.
	 */
	.url-field-overlays {
		position: absolute;
		top: calc(var(--input-tool-size, 34px) / 2 + 0.55rem);
		right: var(--input-trailing-inset, 0.6rem);
		transform: translateY(-50%);
		display: flex;
		align-items: center;
		gap: var(--input-tool-gap, 0.25rem);
	}

	.url-warning-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: var(--input-tool-size, 34px);
		height: var(--input-tool-size, 34px);
		padding: 0;
		background: none;
		border: none;
		color: #e11d48;
		cursor: pointer;
	}

	.lang-card:hover {
		border-color: var(--color-ocean) !important;
		opacity: 0.9;
	}

	.btn-large {
		height: 60px;
		border-radius: 30px;
	}

	.form-input.input-error {
		border-color: #e11d48;
		background: rgba(225, 29, 72, 0.02);
	}

	/* ── Upload info modal ──────────────────────────────────────────────── */
	.modal-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.45);
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
	}

	.modal-content {
		background: var(--bg-card);
		border-radius: 24px;
		padding: 2rem;
		width: min(600px, 90vw);
		box-shadow: 0 24px 80px rgba(0, 0, 0, 0.18);
	}

	.modal-content h3 {
		font-size: 1.2rem;
		font-weight: 700;
		color: var(--text-title);
		margin: 0;
	}

	/* Article form header */
	.af-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 3rem;
		gap: 1rem;
	}
	.af-title-group {
		display: flex;
		align-items: center;
		gap: 1rem;
		min-width: 0;
	}
	.af-back-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		border: 2px solid var(--color-border);
		color: var(--color-muted-text);
		text-decoration: none;
		flex-shrink: 0;
		transition: border-color 0.15s, color 0.15s;
	}
	.af-back-btn:hover {
		border-color: var(--accent-primary);
		color: var(--accent-primary);
	}
	.af-title {
		font-family: var(--font-heading);
		color: var(--text-title);
		font-size: 1.8rem;
		margin: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.af-actions {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		flex-shrink: 0;
	}
	.af-icon-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		border-radius: 12px;
		border: 2px solid var(--color-border);
		background: none;
		color: var(--color-muted-text);
		cursor: pointer;
		transition: border-color 0.15s, color 0.15s, background 0.15s;
	}
	.af-icon-btn:hover {
		border-color: var(--accent-primary);
		color: var(--accent-primary);
		background: rgba(33, 150, 186, 0.07);
	}
	.af-submit-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.55rem 1.4rem;
		border-radius: 14px;
		background: var(--accent-primary);
		color: var(--text-on-accent);
		border: none;
		font-size: 0.9rem;
		font-weight: 700;
		cursor: pointer;
		transition: opacity 0.15s, transform 0.15s;
		white-space: nowrap;
	}
	.af-submit-btn:hover:not(:disabled) {
		opacity: 0.88;
		transform: translateY(-1px);
	}
	.af-submit-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	@media (max-width: 620px) {
		.af-header { flex-wrap: wrap; }
		.af-title-group { flex: 1 0 100%; order: 1; min-width: 0; }
		.af-title { font-size: 1.35rem; }
		.af-actions { order: 2; }
		.af-submit-btn { font-size: 0.82rem; padding: 0.5rem 1rem; }
	}
	.cover-section-hd {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1.5rem;
		gap: 0.75rem;
		flex-wrap: wrap;
	}

	.cover-actions {
		display: flex;
		gap: 0.5rem;
	}

	.bottom-actions-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 1rem;
		gap: 2rem;
	}

	.bottom-actions-left {
		display: flex;
		gap: 1rem;
	}

	.bottom-submit-btn {
		padding: 1rem 4rem;
		font-size: 1.1rem;
	}

	.mode-toggle-group {
		display: flex;
		background: var(--color-ice-blue);
		padding: 0.25rem;
		border-radius: 12px;
		border: var(--hairline-width) solid rgba(0, 95, 174, 0.08);
		align-self: flex-start;
	}

	:global(.dark-theme) .mode-toggle-group {
		background: rgba(255, 255, 255, 0.03);
		border-color: rgba(255, 255, 255, 0.1);
	}

	.mode-btn {
		padding: 0.4rem 1.25rem;
		border: none;
		border-radius: 10px;
		background: none;
		cursor: pointer;
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--color-muted-text);
		transition: all 0.2s;
	}

	.mode-btn:hover:not(.active) {
		background: rgba(33, 150, 186, 0.08);
		color: var(--accent-primary);
	}

	.mode-btn.active {
		background: var(--bg-card);
		color: var(--accent-text);
		box-shadow: 0 2px 8px rgba(0,0,0,0.08);
	}

	:global(.dark-theme) .mode-btn.active {
		background: var(--accent-primary);
		color: var(--text-on-accent);
	}

	/* Content Type Selector */
	.af-type-selector {
		margin-bottom: 2rem;
		padding-bottom: 2rem;
		border-bottom: 1px solid rgba(0,0,0,0.05);
	}
	.af-type-selector .mode-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}

	@media (max-width: 640px) {
		.af-type-selector .mode-toggle-group {
			flex-direction: column;
			align-items: stretch;
			width: 100%;
		}
		.af-type-selector .mode-btn {
			justify-content: flex-start;
			padding: 0.75rem 1.25rem;
		}

		.date-toggle-group {
			flex-wrap: wrap;
		}
		
		.cover-actions {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			width: 100%;
		}
		.cover-actions button {
			width: 100%;
			justify-content: center;
		}

		.bottom-actions-row {
			flex-direction: column;
			align-items: stretch !important;
			gap: 1rem !important;
		}
		.bottom-actions-left {
			flex-direction: column;
			width: 100%;
		}
		.bottom-actions-left > * {
			width: 100%;
			justify-content: center;
		}
		.bottom-submit-btn {
			width: 100%;
		}
	}

	/* Category Selector */
</style>
