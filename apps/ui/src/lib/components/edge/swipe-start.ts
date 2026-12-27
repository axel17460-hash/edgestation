/** Finger movement in px before a drag counts. */
export const SLOP_PX = 10;

export const SLIDER = 'input[type="range"], [role="slider"]';
/** Controls that a finger drags. They keep every touch that starts on them. */
const DRAGGED = `${SLIDER}, [role="scrollbar"]`;

const scrolls = /auto|scroll/;

/**
 * How far in px `el` can still scroll for a finger that moves by `dy`, which is below 0 for a move
 * up. The browser rounds the scroll position, so 1 px or less is the end.
 */
export function roomFor(el: Element, dy: number): number {
	if (!scrolls.test(getComputedStyle(el).overflowY)) return 0;
	return dy < 0 ? el.scrollHeight - el.clientHeight - el.scrollTop : el.scrollTop;
}

/**
 * Tells if a vertical swipe that starts on `path` belongs to the page and not to the widget there.
 * `path` holds the elements under the finger up to the area, the deepest one first. `dy` is below 0
 * for a swipe up. A slider keeps its touches, and so does any element that turns off the vertical
 * touches of the browser (`touch-action`), because it handles them itself. A list keeps the swipe
 * while it can scroll that way, except on the edge with the dots (`onEdge`): a swipe there always
 * changes the widget, also over a horizontal slider. A button does not: it only needs a tap.
 */
export function isFreeSwipe(path: Element[], dy: number, onEdge = false): boolean {
	return path.every((el) => {
		if (onEdge && el.matches(SLIDER) && el.clientWidth > el.clientHeight) return true;
		if (el.matches(DRAGGED)) return false;
		const { touchAction } = getComputedStyle(el);
		if (touchAction === 'none' || touchAction === 'pan-x') return false;
		return onEdge || roomFor(el, dy) <= 1;
	});
}
