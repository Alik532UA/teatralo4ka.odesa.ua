<script lang="ts">
		import { slide } from 'svelte/transition';
		import { staticAsset } from '#lib/utils/asset';
	import { Camera, ImagePlus, Images, Plus, Trash2 } from '@lucide/svelte';
	import ContactMenuBody from '../ContactMenuBody.svelte';
	import {
		MAX_EXTRA_AVATARS,
		MAX_GALLERY_PHOTOS,
		type ExistingAvatarAction,
		type SubmissionExistingAvatarDecision,
		type SubmissionVariant
	} from '#lib/schemas/submissions';
	import { isPrimaryAvatarRequired } from '#lib/utils/questionnaireHelpers';

	interface Props {
		variant: SubmissionVariant;
		existingHasPhoto?: boolean;
		existingAvatarActions?: SubmissionExistingAvatarDecision[];
		photoUrl: string;
		avatarViaMessenger: boolean;
		extraAvatars: string[];
		galleryPhotos: string[];
	}

	let {
		variant,
		existingHasPhoto = false,
		existingAvatarActions = $bindable([]),
		photoUrl = $bindable(),
		avatarViaMessenger = $bindable(),
		extraAvatars = $bindable(),
		galleryPhotos = $bindable()
	}: Props = $props();

	let extraAvatarInput = $state('');
	let galleryInput = $state('');
	let messengerPulseKey = $state(0);

	const ACTION_LABELS: ReadonlyArray<readonly [ExistingAvatarAction, string]> = [
		['keep', 'Залишаємо'],
		['replace', 'Змінюємо'],
		['remove', 'Прибираємо']
	];

	const primaryMissing = $derived(
		isPrimaryAvatarRequired({
			name: '',
			departments: ['theatre'],
			variant,
			photoUrl,
			avatarViaMessenger,
			existingAvatarActions,
			existingHasPhoto
		})
	);

	function setExistingAction(index: number, action: ExistingAvatarAction) {
		const target = existingAvatarActions[index];
		existingAvatarActions = existingAvatarActions.map((item, idx) => {
			if (idx !== index) return item;
			const { replacementUrl: _removed, ...rest } = item;
			return action === 'replace' && _removed !== undefined
				? { ...rest, action, replacementUrl: _removed }
				: { ...rest, action };
		});
		if (target?.isPrimary && action !== 'replace') {
			photoUrl = '';
			avatarViaMessenger = false;
		}
	}

	function setExistingReplacementUrl(index: number, val: string) {
		existingAvatarActions = existingAvatarActions.map((item, idx) =>
			idx === index ? { ...item, replacementUrl: val } : item
		);
	}

	function markPrimaryReplaceIfNeeded() {
		const idx = existingAvatarActions.findIndex((a) => a.isPrimary && a.action !== 'replace');
		if (idx !== -1) setExistingAction(idx, 'replace');
	}

	function onMessengerToggle() {
		if (avatarViaMessenger) {
			messengerPulseKey++;
			markPrimaryReplaceIfNeeded();
		}
	}

	function appendLinks(raw: string, list: string[], max: number): string[] {
		const parts = raw
			.split(/[\r\n]+/)
			.map((s) => s.trim())
			.filter(Boolean);
		if (!parts.length) return list;
		const next = [...list];
		for (const p of parts) {
			if (next.length >= max) break;
			if (!next.includes(p)) next.push(p);
		}
		return next;
	}

	function addExtraAvatars() {
		extraAvatars = appendLinks(extraAvatarInput, extraAvatars, MAX_EXTRA_AVATARS);
		extraAvatarInput = '';
	}

	function addGalleryPhotos() {
		galleryPhotos = appendLinks(galleryInput, galleryPhotos, MAX_GALLERY_PHOTOS);
		galleryInput = '';
	}

	function commitLinksOnBlur(raw: string, addFn: () => void) {
		if (raw.trim().length > 0) addFn();
	}
</script>

<section class="gq__card gq__two-col" data-testid="gq-step-3-section">
	<div class="gq__photo-notice">
		<strong>Чому тут посилання замість завантаження файлів?</strong>
		<p class="gq__muted">
			Сайт не має можливості приймати файли чи зображення напряму з міркувань безпеки та через вартість зберігання. Ви можете:
		</p>
		<ul class="gq__photo-options">
			<li>надіслати фотографії адміністратору у будь-який зручний месенджер;</li>
			<li>завантажити фото на Google Диск, в Instagram, Facebook тощо й вставити посилання;</li>
			<li>завантажити на будь-кий безкоштовний фотохостинг (наприклад, Postimages, ImgBB) й вставити посилання.</li>
		</ul>
		<div class="gq__photo-messengers">
			<ContactMenuBody
				testIdPrefix="gq-photo-contact"
				size="strip"
				showGreeting={false}
				pulseKey={messengerPulseKey}
			/>
		</div>
	</div>

	<div class="gq__col-stack">
		{#if existingAvatarActions.length > 0}
			<div class="gq__field" data-testid="gq-existing-avatars-list">
				<span class="gq__label">
					<Camera size={15} aria-hidden="true" />
					<span>{existingAvatarActions.length === 1 ? 'Аватарка зараз на сайті' : 'Аватарки зараз на сайті'}</span>
				</span>
				<ul class="gq__existing-avatars">
					{#each existingAvatarActions as av, idx (av.url + idx)}
						<li class="gq__existing-avatar-card">
							<img src={staticAsset(av.url)} alt={av.label ?? 'Аватарка'} width="56" height="56" loading="lazy" class="gq__existing-thumb" />
							<div class="gq__existing-meta">
								<span class="gq__existing-title">{av.label ?? `Аватарка #${idx + 1}`}</span>
								<div class="gq__choice-pills" role="group" aria-label="Дія для {av.label ?? `аватарки #${idx + 1}`}">
									{#each ACTION_LABELS as [act, lbl] (act)}
										<button
											type="button"
											class="gq__choice-pill"
											class:is-active={av.action === act}
											class:is-remove={act === 'remove' && av.action === 'remove'}
											onclick={() => setExistingAction(idx, act)}
											data-testid="gq-existing-avatar-{idx}-{act}-btn"
										>
											{lbl}
										</button>
									{/each}
								</div>
								{#if !av.isPrimary && av.action === 'replace'}
									<input
										type="text"
										maxlength="500"
										value={av.replacementUrl ?? ''}
										oninput={(e) => setExistingReplacementUrl(idx, e.currentTarget.value)}
										placeholder="Посилання на нову аватарку"
										class="gq__input gq__inline-input"
										class:is-required-empty={!av.replacementUrl?.trim() && !avatarViaMessenger}
									/>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		<div class="gq__field">
		<label for="gq-photo">
			<Camera size={15} aria-hidden="true" />
			<span>{existingAvatarActions.some((a) => a.isPrimary && a.action === 'keep') ? 'Нова основна аватарка (опціонально)' : 'Основна аватарка'}</span>
		</label>
		{#if variant === 'graduate'}
			<small class="gq__hint"><span class="gq__phrase">Фото бажано кольорове</span> <span class="gq__phrase">та без рук біля обличчя</span></small>
		{/if}
		<input
			id="gq-photo"
			type="text"
			maxlength="500"
			bind:value={photoUrl}
			oninput={() => { if (photoUrl.trim()) markPrimaryReplaceIfNeeded(); }}
			disabled={avatarViaMessenger}
			placeholder="Посилання на фото (Google Диск, Instagram або фотохостинг)"
			class="gq__input"
			class:is-required-empty={primaryMissing}
			data-testid="gq-photo-input"
		/>
		<label class="switch-label gq__switch-label">
			<input
				type="checkbox"
				class="switch-input"
				bind:checked={avatarViaMessenger}
				onchange={onMessengerToggle}
				data-testid="gq-photo-messenger-checkbox"
			/>
			<span class="switch-slider"></span>
			<span class="switch-text"><span class="gq__phrase">Надішлю основну аватарку</span> <span class="gq__phrase">особисто в месенджер</span></span>
		</label>
		{#if avatarViaMessenger}
			<div
				class="gq__inline-messengers"
				transition:slide={{ duration: 200 }}
				data-testid="gq-photo-inline-messengers-panel"
			>
				<span class="gq__muted">Надішліть фото у зручний месенджер:</span>
				<ContactMenuBody
					testIdPrefix="gq-photo-inline-contact"
					size="strip"
					showGreeting={false}
					pulseKey={messengerPulseKey}
				/>
			</div>
		{/if}
	</div>

	<div class="gq__field">
		<label for="gq-extra-avatar"><ImagePlus size={15} aria-hidden="true" /><span><span class="gq__phrase">Додаткові аватарки</span> <span class="gq__phrase">(опціонально)</span></span></label>
		<div class="gq__add-row">
			<input
				id="gq-extra-avatar"
				type="text"
				maxlength="500"
				bind:value={extraAvatarInput}
				disabled={extraAvatars.length >= MAX_EXTRA_AVATARS}
				placeholder="Посилання на додаткову аватарку"
				class="gq__input"
				onblur={() => commitLinksOnBlur(extraAvatarInput, addExtraAvatars)}
				onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addExtraAvatars())}
			/>
			<button
				type="button"
				class="gq__btn gq__btn--outline"
				disabled={!extraAvatarInput.trim() || extraAvatars.length >= MAX_EXTRA_AVATARS}
				onclick={addExtraAvatars}
				data-testid="gq-add-extra-avatar-btn"
			>
				<Plus size={16} aria-hidden="true" /><span>Додати</span>
			</button>
		</div>
		{#if extraAvatars.length > 0}
			<ul class="gq__items gq__items--scroll">
				{#each extraAvatars as url, i (`${url}:${i}`)}
					<li>
						<span class="gq__url-text">{url}</span>
						<button type="button" class="gq__del" onclick={() => (extraAvatars = extraAvatars.filter((_, idx) => idx !== i))} aria-label="Видалити аватарку" data-testid="gq-extra-avatar-del-{i}-btn">
							<Trash2 size={14} aria-hidden="true" />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<div class="gq__field">
		<label for="gq-gallery-input"><Images size={15} aria-hidden="true" /><span><span class="gq__phrase">Галерея фотографій</span> <span class="gq__phrase">(опціонально — фото з вистав, репетицій, випуску)</span></span></label>
		<div class="gq__add-row gq__add-row--top">
			<textarea
				id="gq-gallery-input"
				bind:value={galleryInput}
				rows="2"
				disabled={galleryPhotos.length >= MAX_GALLERY_PHOTOS}
				placeholder="Посилання на альбом/папку або список посилань (кожне з нового рядка)"
				class="gq__input"
				onblur={() => commitLinksOnBlur(galleryInput, addGalleryPhotos)}
			></textarea>
			<button
				type="button"
				class="gq__btn gq__btn--outline"
				disabled={!galleryInput.trim() || galleryPhotos.length >= MAX_GALLERY_PHOTOS}
				onclick={addGalleryPhotos}
				data-testid="gq-add-gallery-btn"
			>
				<Plus size={16} aria-hidden="true" /><span>Додати</span>
			</button>
		</div>
		{#if galleryPhotos.length > 0}
			<ul class="gq__items gq__items--scroll">
				{#each galleryPhotos as url, i (`${url}:${i}`)}
					<li>
						<span class="gq__url-text">{url}</span>
						<button type="button" class="gq__del" onclick={() => (galleryPhotos = galleryPhotos.filter((_, idx) => idx !== i))} aria-label="Видалити фото з галереї" data-testid="gq-gallery-del-{i}-btn">
							<Trash2 size={14} aria-hidden="true" />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		</div>
	</div>
</section>
