/** Controls that a finger drags. They keep every touch that starts on them. */
const DRAGGED = 'input[type="range"], [role="slider"], [role="scrollbar"]';

const scrolls = /auto|scroll/;

/**
 * Tells if a vertical swipe that starts on `path` belongs to the page and not to the widget there.
 * `path` holds the elements under the finger up to the area, the deepest one first. `dy` is below 0
 * for a swipe up. A slider keeps its touches, and so does any element that turns off the vertical
 * touches of the browser (`touch-action`), because it handles them itself. A list keeps the swipe
 * while it can scroll that way. A button does not: it only needs a tap.
 */
export function isFreeSwipe(path: Element[], dy: number): boolean {
	return path.every((el) => {
		if (el.matches(DRAGGED)) return false;
		const { touchAction, overflowY } = getComputedStyle(el);
		if (touchAction === 'none' || touchAction === 'pan-x') return false;
		if (!scrolls.test(overflowY)) return true;
		// The browser rounds the scroll position, so leave 1 px.
		const left = dy < 0 ? el.scrollHeight - el.clientHeight - el.scrollTop : el.scrollTop;
		return left <= 1;
	});
}
