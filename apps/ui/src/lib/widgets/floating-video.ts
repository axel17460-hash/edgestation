import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { cleanupOf } from '#lib/tauri/events.ts';
import type { Cleanup } from './types';
import { isMoving, overlayElements, trackView } from './webview/motion';

/** A widget that holds a place for the floating video of the browser (`api.floatingVideo`). */
interface Dock {
	target: HTMLElement;
	/** Gets true while a floating video is open. */
	report: (open: boolean) => void;
	fail: (error: unknown) => void;
}

/** In the order that the widgets mounted. There is one video, so the first dock on screen gets it. */
const docks = new Set<Dock>();
/** `undefined` until the host sends the first state. */
let open: boolean | undefined;
let stop: Cleanup | undefined;
let queue: Promise<unknown> = Promise.resolve();

/** True if a question of the app covers `rect`. The video is above the page, so it would hide it. */
const asked = (rect: DOMRect) =>
	[...overlayElements()].some((el) => {
		if (el.getAttribute('role') !== 'alertdialog') return false;
		const o = el.getBoundingClientRect();
		return o.left < rect.right && o.right > rect.left && o.top < rect.bottom && o.bottom > rect.top;
	});

/**
 * The place of the video over `target`, or `null` while it cannot show there. It is the window of
 * another app above the page, so it cannot slide or fade with the page. The check allows 1 px of
 * error for rounded values.
 */
function placeOver(target: HTMLElement) {
	if (isMoving(target) || !target.checkVisibility({ visibilityProperty: true })) return null;
	const rect = target.getBoundingClientRect();
	const { left: x, top: y, right, bottom, width, height } = rect;
	const inside = x >= -1 && y >= -1 && right <= innerWidth + 1 && bottom <= innerHeight + 1;
	return width > 0 && height > 0 && inside && !asked(rect) ? { x, y, width, height } : null;
}

/** Puts the video over the first dock that is on screen, or behind the Edge without one. */
function place() {
	if (!open) return;
	let bounds: ReturnType<typeof placeOver> = null;
	for (const dock of docks) if ((bounds = placeOver(dock.target))) break;
	// One call at a time, so that an old place cannot overtake a new one.
	return (queue = queue
		.then(() => invoke('floating_video_place', { bounds }))
		.catch((error: unknown) => console.error(error)));
}

function start(): Cleanup {
	const listening = listen<boolean>('floating-video:changed', ({ payload }) => {
		open = payload;
		for (const dock of [...docks]) dock.report(payload);
		void place();
	});
	// Listen first, because the host sends the current state when the watch starts.
	listening
		.then(() => invoke('floating_video_watch', { on: true }))
		.catch((error: unknown) => {
			for (const dock of [...docks]) dock.fail(error);
		});
	const stopListening = cleanupOf(listening);
	const untrack = trackView({ place, picture() {} });
	return () => {
		stopListening();
		untrack();
		open = undefined;
		// After the start, so that a widget that leaves at once does not leave the watch on.
		listening.then(() => invoke('floating_video_watch', { on: false })).catch(console.error);
	};
}

/**
 * Holds a place for the floating video of the browser over `target`. Calls `report` when a video
 * opens or closes, and at once if the state is known. An error from the host goes to `fail`.
 * Returns the function that gives the place up. Then the video goes to another dock, or back to
 * where the browser opened it.
 */
export function holdFloatingVideo(
	target: HTMLElement,
	report: Dock['report'],
	fail: Dock['fail']
): Cleanup {
	const dock: Dock = { target, report, fail };
	docks.add(dock);
	const resize = new ResizeObserver(() => void place());
	resize.observe(target);
	if (stop) {
		if (open !== undefined) report(open);
	} else stop = start();
	return () => {
		resize.disconnect();
		if (!docks.delete(dock)) return;
		if (docks.size) return void place();
		stop?.();
		stop = undefined;
	};
}
