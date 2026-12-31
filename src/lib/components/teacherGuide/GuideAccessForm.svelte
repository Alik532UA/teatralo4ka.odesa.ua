<script lang="ts">
	import {
		ACCESS_FORM_EMBED_URL,
		ACCESS_FORM_URL,
		TELEGRAM_HANDLE,
		TELEGRAM_URL
	} from '#lib/data/teacherGuide';
</script>

<!--
	Форма заявки на доступ: окремий компонент, бо її показують у двох місцях: на
	кроці «Доступ» і в запитаннях-відповідях («Я не можу відкрити папку»), щоб
	тим, хто вже заповнював, не доводилося шукати її поза сторінкою.
-->
<iframe
	class="form"
	src={ACCESS_FORM_EMBED_URL}
	title="Форма заявки на доступ до таблиць"
	loading="lazy"
	data-testid="teacher-guide-access-form"
>
	Завантаження…
</iframe>

<p class="tg-status" data-testid="teacher-guide-access-fallback-text">
	Форма не відкривається?
	<a class="tg-link" href={ACCESS_FORM_URL} target="_blank" rel="external noopener noreferrer" data-testid="teacher-guide-access-form-link">Відкрити в новій вкладці</a>
	(після відправки закрийте її, і ви знову тут). Або напишіть Аліку в Telegram:
	<a class="tg-link" href={TELEGRAM_URL} target="_blank" rel="external noopener noreferrer" data-testid="teacher-guide-access-telegram-link">{TELEGRAM_HANDLE}</a>.
</p>

<style>
	.form {
		width: 100%;
		height: min(40rem, 70dvh);
		min-height: 26rem;
		border: var(--hairline-width) solid var(--border-main);
		border-radius: 0.5rem;
		background: var(--bg-surface);
	}
</style>
