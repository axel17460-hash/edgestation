<script lang="ts">
	import type { Placement } from '#lib/layout/types.ts';
	import { createPause } from '#lib/widgets/api/timers.ts';
	import WidgetSlot from './WidgetSlot.svelte';

	/** One widget of a stack. It fills the cells of the stack, and slides with a swipe. */
	let {
		widget,
		started,
		paused,
		hidden,
		handle,
		y,
		slide
	}: {
		widget: Placement;
		started: boolean;
		/** Stops its timers, while the page or the widget is out of view. */
		paused: boolean;
		/** Hides the card, but keeps the widget mounted and at its size. */
		hidden: boolean;
		/** Leaves room on the right for the handle of the stack. */
		handle: boolean;
		/** The distance from its place in pixels, below 0 for above. */
		y: number;
		/** The CSS transition to its place. */
		slide: string;
	} = $props();

	// svelte-ignore state_referenced_locally
	const pause = createPause(paused);
	$effect(() => pause.set(paused));
</script>

<div
	class="absolute inset-y-0 left-0 grid grid-cols-1 grid-rows-1"
	class:right-0={!handle}
	class:right-8={handle}
	style:transform={y ? `translateY(${y}px)` : undefined}
	style:transition={slide}
>
	<WidgetSlot item={{ ...widget, x: 0, y: 0, w: 1, h: 1 }} {pause} {started} {hidden} />
</div>
