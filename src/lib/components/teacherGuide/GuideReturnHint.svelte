<script lang="ts">
	import { RETURN_HINTS } from '#lib/data/teacherGuideInstructions';
</script>

<!--
	Єдине місце, де людина неминуче виходить зі сторінки: таблиці редагують у
	Google. Частина викладачів не знає, як потім повернутися (особливо коли
	відкрилась окрема програма на телефоні), тож відповідь стоїть поруч із кнопкою,
	а не в довіднику: коротко завжди видно, докладно за одним натисканням.
-->
<p class="tg-status" data-testid="teacher-guide-return-text">
	Таблиця відкриється в новій вкладці. Закінчили? Закрийте її, і ви знову тут.
</p>

<details class="tg-more" data-testid="teacher-guide-return-section">
	<summary data-testid="teacher-guide-return-toggle">Не виходить повернутися сюди?</summary>
	<ul class="tg-list" data-testid="teacher-guide-return-list">
		{#each RETURN_HINTS as hint (hint.id)}
			<li data-testid="teacher-guide-return-{hint.id}-item">
				<strong>{hint.who}.</strong>
				{hint.text}
			</li>
		{/each}
	</ul>
</details>
