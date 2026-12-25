// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initTooltips } from './tooltips';

const over = (el: Element, pointerType = 'mouse') => {
	const event = new MouseEvent('pointerover', { bubbles: true });
	Object.defineProperty(event, 'pointerType', { value: pointerType });
	el.dispatchEvent(event);
};
const tip = () => document.getElementById('app-tooltip')!;

describe('власний тултіп', () => {
	let stop: () => void;

	beforeEach(() => {
		vi.useFakeTimers();
		// jsdom не має Popover API.
		HTMLElement.prototype.showPopover = function () {
			this.dataset.open = 'true';
		};
		HTMLElement.prototype.hidePopover = function () {
			delete this.dataset.open;
		};
		document.body.innerHTML = `
			<a href="#" title="Предок"><button title="Копіювати"><svg></svg></button></a>
			<p id="away">інше</p>
			<iframe title="Відео"></iframe>`;
		stop = initTooltips();
	});

	afterEach(() => {
		stop();
		vi.useRealTimers();
	});

	const button = () => document.querySelector('button')!;

	it('глушить стандартний, показує наш і повертає title на виході', () => {
		over(button());
		expect(button().getAttribute('title')).toBe('');
		expect(button().getAttribute('aria-label'), 'значок без тексту лишається з назвою').toBe('Копіювати');
		vi.advanceTimersByTime(400);
		expect(tip().dataset.open).toBe('true');
		expect(tip().textContent).toBe('Копіювати');

		over(document.getElementById('away')!);
		expect(tip().dataset.open).toBeUndefined();
		expect(button().getAttribute('title')).toBe('Копіювати');
		expect(button().hasAttribute('aria-label')).toBe(false);
	});

	it('бере новий підпис, коли кнопка перемкнулась під вказівником', async () => {
		over(button());
		vi.advanceTimersByTime(400);
		button().setAttribute('title', 'Скопійовано');
		await Promise.resolve();
		expect(tip().textContent).toBe('Скопійовано');
		expect(button().getAttribute('title')).toBe('');
	});

	it('не чіпає дотик і назву кадру', () => {
		over(button(), 'touch');
		expect(button().getAttribute('title')).toBe('Копіювати');
		over(document.querySelector('iframe')!);
		expect(document.querySelector('iframe')!.getAttribute('title')).toBe('Відео');
	});
});
