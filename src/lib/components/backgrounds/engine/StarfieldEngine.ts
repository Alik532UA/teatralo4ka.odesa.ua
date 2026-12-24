import { CanvasEngine } from './CanvasEngine';
import { StarfieldScene } from './starfieldScene';

/**
 * Зіркове поле на ГОЛОВНОМУ потоці — запасний шлях.
 *
 * Звичайно поле малює `starfield.worker` (див. `starfieldHost`, там і причина).
 * Цей рушій вмикається лише там, де браузер не вміє малювати канвас у фоновому
 * потоці, — старий Android WebView чи Safari. Вигляд той самий: лічба й
 * малювання спільні, у `starfieldScene`.
 *
 * ## Чому саме тут НЕ малюються фотографії
 *
 * Фотографії випускників — це DOM-кнопки поверх цього канваса, не піксели на
 * ньому. Причина не в зручності: ціль на canvas неможливо ані сфокусувати з
 * клавіатури, ані озвучити читалкою, ані виміряти гейтом розміру цілі дотику
 * (`e2e/touch-targets.spec.ts`), а зображення втратило б `srcset` і на телефоні
 * з DPR 3 стало б мутним. Canvas тут відповідає рівно за фон.
 *
 * ## Реакція на курсор і `prefers-reduced-motion`
 *
 * Слухачі вішаються завжди, а рухається поле лише поки крутиться цикл кадрів —
 * а його `CanvasEngine` при `prefers-reduced-motion` не запускає взагалі
 * (ACCESSIBILITY-v9 § 7). Тобто окремої перевірки тут немає й не потрібно.
 */
export class StarfieldEngine extends CanvasEngine {
	private scene = new StarfieldScene((size) => {
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;
		return canvas;
	});

	private handlePointerMoveBound = (e: PointerEvent) => this.handlePointerMove(e);
	private handlePointerLeaveBound = () => this.scene.pointerLeave();

	public override mount(canvas: HTMLCanvasElement) {
		super.mount(canvas);
		if (typeof window !== 'undefined') {
			window.addEventListener('pointermove', this.handlePointerMoveBound, { passive: true });
			window.addEventListener('pointerleave', this.handlePointerLeaveBound, { passive: true });
		}
	}

	public override unmount() {
		if (typeof window !== 'undefined') {
			window.removeEventListener('pointermove', this.handlePointerMoveBound);
			window.removeEventListener('pointerleave', this.handlePointerLeaveBound);
		}
		super.unmount();
	}

	/** Прямокутник канваса кешується: сцена нерухома, а мірити його на кожну подію дорого. */
	private rect: DOMRect | null = null;

	private handlePointerMove(e: PointerEvent) {
		if (!this.canvas) return;
		this.rect ??= this.canvas.getBoundingClientRect();
		this.scene.pointer(e.clientX - this.rect.left, e.clientY - this.rect.top);
	}

	protected init() {
		this.rect = null;
		this.scene.init(this.width, this.height);
	}

	protected draw() {
		if (!this.ctx) return;
		this.scene.draw(this.ctx, this.getColors().primary, performance.now());
	}
}
