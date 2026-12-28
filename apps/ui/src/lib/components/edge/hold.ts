import { SLIDER } from './swipe-start.ts';

/** Controls that a finger can stay on, such as a button to hold while you talk. */
const HELD = `a, button, input, textarea, select, summary, label, video, iframe, [role="button"], [contenteditable], ${SLIDER}`;

/**
 * True if the widget under the finger keeps a long press for itself: it handled the press, or the
 * finger is on a control, or on a part that turns off the touches of the browser.
 */
export function holdsItself(event: PointerEvent): boolean {
	if (event.defaultPrevented) return true;
	return event
		.composedPath()
		.some(
			(el) =>
				el instanceof Element && (el.matches(HELD) || getComputedStyle(el).touchAction === 'none')
		);
}
