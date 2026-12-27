import { roomFor, SLIDER, SLOP_PX } from './swipe-start.ts';

/** The glide slows down by this factor in each ms, about as the browser does it. */
const SLOWDOWN = 0.996;
const SLOWEST_PX_PER_MS = 0.03;
/** A finger that rests this long before it lifts does not make the list glide. */
const REST_MS = 60;

/**
 * The list to scroll for a vertical drag on `path`, when the browser will not do it: the drag
 * starts on a horizontal slider that turns off the vertical touches of the browser. The slider has
 * no use for such a drag.
 */
export function listBehindSlider(path: Element[], dy: number): Element | undefined {
	const at = path.findIndex((el) => el.matches(SLIDER));
	if (at < 0) return;
	const slider = path[at];
	if (slider.clientWidth <= slider.clientHeight) return;
	if (!/^(none|pan-x)/.test(getComputedStyle(slider).touchAction)) return;
	return path.slice(at + 1).find((el) => roomFor(el, dy) > 1);
}

/** Lets a finger that lands on a horizontal slider scroll the list around it, up or down. */
export function scrollOnSliders(root: HTMLElement) {
	let touch: { id: number; pointer?: number; path: Element[]; x: number; y: number } | null = null;
	let pointer: number | undefined;
	let list: Element | undefined;
	let last = { y: 0, t: 0 };
	/** In px per ms, above 0 toward the end of the list. */
	let speed = 0;
	let frame = 0;

	const find = (e: TouchEvent) =>
		[...e.changedTouches].find(({ identifier }) => identifier === touch?.id);

	function drop() {
		touch = null;
		list = undefined;
	}

	function down(e: PointerEvent) {
		if (e.pointerType === 'touch') pointer = e.pointerId;
	}

	function start(e: TouchEvent) {
		cancelAnimationFrame(frame);
		// Two fingers turn the page.
		if (e.touches.length > 1) return drop();
		const all = e.composedPath();
		const { identifier: id, clientX: x, clientY: y } = e.changedTouches[0];
		const path = all.slice(0, all.indexOf(root)).filter((el) => el instanceof Element);
		touch = { id, pointer, path, x, y };
	}

	function move(e: TouchEvent) {
		const at = find(e);
		if (!touch || !at) return;
		// The swipe between widgets took it.
		if (e.defaultPrevented) return drop();
		if (!list) {
			const dx = at.clientX - touch.x;
			const dy = at.clientY - touch.y;
			if (Math.max(Math.abs(dx), Math.abs(dy)) <= SLOP_PX) return;
			if (Math.abs(dy) > Math.abs(dx)) list = listBehindSlider(touch.path, dy);
			if (!list) return drop();
			// The slider loses the finger, so it cannot move any more.
			if (touch.pointer !== undefined) list.setPointerCapture(touch.pointer);
			last = { y: touch.y + Math.sign(dy) * SLOP_PX, t: e.timeStamp };
			speed = 0;
		}
		if (e.cancelable) e.preventDefault();
		const by = last.y - at.clientY;
		const ms = e.timeStamp - last.t;
		list.scrollTop += by;
		if (ms > 0) speed = 0.7 * (by / ms) + 0.3 * speed;
		last = { y: at.clientY, t: e.timeStamp };
	}

	function end(e: TouchEvent) {
		if (!find(e)) return;
		if (list && e.timeStamp - last.t < REST_MS) glide(list);
		drop();
	}

	function glide(el: Element) {
		let before = performance.now();
		// The browser can round `scrollTop`, so add up here.
		let top = el.scrollTop;
		const step = (now: number) => {
			const ms = Math.max(0, now - before);
			before = now;
			top += speed * ms;
			speed *= SLOWDOWN ** ms;
			el.scrollTop = top;
			if (Math.abs(speed) > SLOWEST_PX_PER_MS && roomFor(el, -speed) > 1) {
				frame = requestAnimationFrame(step);
			}
		};
		frame = requestAnimationFrame(step);
	}

	root.addEventListener('pointerdown', down, { capture: true });
	root.addEventListener('touchstart', start, { passive: true });
	root.addEventListener('touchmove', move, { passive: false });
	root.addEventListener('touchend', end);
	root.addEventListener('touchcancel', drop);
	return () => {
		cancelAnimationFrame(frame);
		root.removeEventListener('pointerdown', down, { capture: true });
		root.removeEventListener('touchstart', start);
		root.removeEventListener('touchmove', move);
		root.removeEventListener('touchend', end);
		root.removeEventListener('touchcancel', drop);
	};
}
