<script lang="ts">
	import { Plus } from '@lucide/svelte';
	import EditContactButton from '#lib/components/EditContactButton.svelte';

	/**
	 * Звернення «додай те, чого в архіві немає» — плиткою або рядком.
	 *
	 * ## Звідки взялося
	 *
	 * Картка жила сніпетом у переліку груп і була ПЛИТКОЮ. У плитці вона на
	 * місці, а в двох інших режимах (хронологія, список) та сама плитка стояла
	 * над переліком рядків окремим прямокутником шириною 24rem — тобто в списку
	 * лежав шматок іншого режиму. У переліку вистав звернення не було зовсім.
	 *
	 * Тому один компонент і два вигляди. Різниця не косметична: плитка стоїть
	 * У СІТЦІ й тягнеться на всю висоту клітинки, рядок стоїть НАД переліком і
	 * тягнеться на всю ширину — це різні розкладки, а не різні кольори.
	 *
	 * ## Чому стилі свої, а не сторінкові
	 *
	 * `.group-card` лежить у scoped-стилях сторінки груп, тобто ззовні
	 * недосяжний, а в переліку вистав його немає взагалі. Значення повторені з
	 * нього свідомо: інакше ті самі двадцять рядків мусили б лежати у ДВОХ
	 * сторінках, а не в одному компоненті.
	 *
	 * ## Пунктир — не оздоба
	 *
	 * Він єдине, що відрізняє звернення від справжнього запису поруч. Суцільна
	 * рамка робила б із прохання ще одну групу в переліку, а порожня картка без
	 * рамки читалася б як збій завантаження.
	 */
	interface Props {
		/** «Додати групу» / «Додати виставу». */
		title: string;
		/** Рядок під назвою: чому це прохання, а не кнопка адмінки. */
		hint: string;
		/** Префікс локаторів: `<префікс>-card` і `<префікс>-contact-*`. */
		testIdPrefix: string;
		/**
		 * `tile` — у сітку карток, `row` — над переліком рядків.
		 * Типове `tile`: саме таким звернення й було, поки жило в одному режимі.
		 */
		variant?: 'tile' | 'row';
	}

	let { title, hint, testIdPrefix, variant = 'tile' }: Props = $props();

	let pulseKey = $state(0);

	function triggerPulse() {
		pulseKey++;
	}
</script>

<div
	class="add"
	class:add--tile={variant === 'tile'}
	class:add--row={variant === 'row'}
	data-testid="{testIdPrefix}-card"
>
	<button
		type="button"
		class="add__head-btn"
		onclick={triggerPulse}
		aria-label="{title}: показати контакти"
		data-testid="{testIdPrefix}-head-btn"
	>
		<span class="add__badge" aria-hidden="true"><Plus size={13} /></span>
		<span class="add__title">{title}</span>
	</button>
	<!--
		Значки стоять МІЖ назвою і поясненням, а не після нього.

		Порядок читання: «Додати виставу → ось куди написати → а це навіщо».
		Стоячи в кінці, значки лишалися за поясненням, тобто дія — за її
		обґрунтуванням; людина, яка вже вирішила написати, мусила дочитати рядок,
		щоб дійти до кнопок.

		Розгорнуто, без олівця: прохання написати вже стоїть у назві, і кнопка
		поруч питала б удруге те саме, ховаючи відповідь за ще одним натисканням.

		`showGreeting={false}` — з тієї самої причини, лише на рівень глибше. Меню
		типово малює обличчя й підпис «Привіт!) Щоб внести правки — напиши мені», а
		поруч уже стоїть «Напишіть мені — і показ з'явиться в архіві». Дві різні
		фрази про одну дію змушували читача вибирати, яка з них справжня.
	-->
	<EditContactButton
		testIdPrefix="{testIdPrefix}-contact"
		mode="inline"
		showGreeting={false}
		{pulseKey}
	/>
	<span class="add__hint">{hint}</span>
</div>

<style>
	.add {
		display: flex;
		border-radius: var(--radius-xl, 20px);
		background: var(--bg-card);
		border: var(--hairline-width) dashed var(--border-main);
		box-shadow: var(--shadow-sm);
		color: inherit;
	}

	.add__head-btn {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		background: none;
		border: none;
		padding: 0;
		font: inherit;
		color: inherit;
		cursor: pointer;
		text-align: left;
	}

	.add__head-btn:hover .add__badge {
		background: rgb(99 102 241 / 0.3);
		border-color: rgb(99 102 241 / 0.6);
		transform: scale(1.08);
	}

	.add__head-btn:hover .add__title {
		color: var(--accent-primary);
	}

	/* Коло, а не прямокутник: у значку один символ «+», і фігура мусить бути
	   такою самою в обидва боки. Розмір заданий ЧИСЛОМ, а не паддінгом —
	   паддінг навколо іконки 13px давав 25×19, тобто овал. */
	.add__badge {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: rgb(99 102 241 / 0.15);
		border: var(--hairline-width) solid rgb(99 102 241 / 0.3);
		color: #a5b4fc;
		transition: transform var(--transition-base), background var(--transition-base), border-color var(--transition-base);
	}

	.add__title {
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--text-title);
		line-height: 1.25;
		transition: color var(--transition-base);
	}

	.add__hint {
		font-size: 0.84rem;
		color: var(--text-muted);
		line-height: 1.4;
	}

	/* Плитка: стовпчиком і на всю висоту клітинки сітки — інакше вона була б
	   нижчою за сусідні картки й ряд просів би. */
	.add--tile {
		flex-direction: column;
		gap: 0.6rem;
		height: 100%;
		padding: 1.1rem 1.25rem;
		justify-content: space-between;
	}

	.add--tile .add__hint {
		margin-top: auto;
		padding-top: 0.5rem;
		border-top: 1px dashed var(--border-main);
	}

	/* Рядок: усе в одну лінію, як у сусідніх рядках переліку. Кнопка звернення
	   притиснута до правого краю — там, де в рядках стоять позначки. */
	.add--row {
		flex-direction: row;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		padding: 0.75rem 1.1rem;
		margin-bottom: 1.25rem;
	}

	.add--row .add__hint {
		flex: 1 1 12rem;
		min-width: 0;
	}

	@media (max-width: 640px) {
		/* На телефоні рядок теж стає стовпчиком: три блоки в лінію дають три
		   вузькі колонки, у яких напис переноситься щослова. */
		.add--row {
			flex-direction: column;
			align-items: flex-start;
		}

		.add--row .add__hint {
			flex: none;
		}
	}
</style>
