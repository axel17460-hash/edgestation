<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { besideInStack, stackOf } from '#lib/layout/areas.ts';
	import { cellStyle } from '#lib/layout/grid.ts';
	import type { AreaWidget, Placement } from '#lib/layout/types.ts';
	import { isIdle } from '#lib/widgets/idle.svelte.ts';
	import { loadWidget } from '#lib/widgets/loader.ts';
	import { aboutToMove, layoutChanged, setPartMoving } from '#lib/widgets/webview/motion.ts';
	import AreaCard from './AreaCard.svelte';
	import { isFreeSwipe } from './swipe-start.ts';

	/**
	 * A part of a page that shows one of its widgets, in its own cells. A swipe up or down with one
	 * finger shows the next or the previous one, until the area changes on its own.
	 */
	let {
		area,
		shown,
		paused,
		started
	}: {
		area: Placement;
		/** The widget that the programs in use ask for. Without one, the cells stay empty. */
		shown?: AreaWidget;
		paused: boolean;
		started: boolean;
	} = $props();

	/** The same feel as a page turn (see PageCarousel). */
	const SNAP_MS = 250;
	const SNAP = `transform ${SNAP_MS}ms cubic-bezier(0.2, 0, 0, 1)`;
	const SLOP_PX = 10;
	const COMMIT_RATIO = 0.25;
	const FLICK_PX_PER_MS = 0.4;
	/** The space between two cards that slide, as between two cards of the page. */
	const GAP = 12;

	let root: HTMLElement;
	let height = $state(0);

	const stack = $derived(stackOf(area, isIdle));
	const stacked = $derived(stack.length > 1);
	/** The widget that the user swiped to, by id. */
	let picked = $state<string>();
	const current = $derived((picked && stack.find(({ id }) => id === picked)) || shown);
	/**
	 * The widgets to keep mounted out of view, by id. These are the ones that the user swiped away
	 * from, so a swipe back is instant, and the ones that a swipe can bring now.
	 */
	let kept = $state.raw<string[]>([]);

	/** The finger on the area, from where and when it landed. */
	let touch: {
		id: number;
		pointer?: number;
		path: Element[];
		x: number;
		y: number;
		t: number;
		/** Where the finger was when the cards began to follow it. */
		from?: number;
	} | null = null;
	let pointer: number | undefined;

	/** The widget that slides in or out beside the current one: 1 if it is below, -1 if above. */
	let other = $state.raw<{ id: string; side: number }>();
	let offset = $state(0);
	let dragging = $state(false);
	let settle: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(settle));

	function stop() {
		clearTimeout(settle);
		touch = null;
		other = undefined;
		dragging = false;
		offset = 0;
	}

	// The area follows the programs again when they ask for another widget.
	const asked = $derived(shown?.id);
	$effect.pre(() => {
		void asked;
		untrack(() => {
			picked = undefined;
			kept = [];
			stop();
		});
	});

	const sliding = $derived(!!other);
	$effect(() => {
		setPartMoving(root, sliding);
		return () => setPartMoving(root, false);
	});
	$effect(() => {
		void current?.id;
		layoutChanged();
	});

	const mounted = $derived(
		(area.contexts ?? []).filter(
			({ id, widget, whenBusy }) =>
				// A widget that shows only while it has something to show stays mounted, to tell when.
				widget && (whenBusy || id === current?.id || id === other?.id || kept.includes(id))
		)
	);

	/**
	 * The widgets that a native view or a floating video covers. It takes every touch, so these
	 * leave room for a handle.
	 */
	let covered = $state.raw<string[]>([]);
	const widgets = $derived([...new Set(stack.map(({ widget }) => widget))].join());
	$effect(() => {
		// One widget has nothing to swipe to, so it needs no handle.
		if (!stacked) return;
		let open = true;
		const found = widgets.split(',').map((id) =>
			// The card of the widget shows why it does not load.
			loadWidget(id).then(
				({ manifest }) =>
					manifest.permissions?.some((p) => p === 'webview' || p === 'video') ? [id] : [],
				() => []
			)
		);
		void Promise.all(found).then((ids) => open && (covered = ids.flat()));
		return () => (open = false);
	});
	const hasHandle = (widget: string) => stacked && covered.includes(widget);

	const keep = (ids: string[]) => (kept = [...new Set([...kept, ...ids])]);

	/** Brings the widget on `side` into view, out of the view at that side. */
	function bring(side: number) {
		const next = current && besideInStack(stack, current.id, side);
		other = next && { id: next.id, side };
	}

	/** Slides the cards to their places. With `turn`, the other widget becomes the current one. */
	function snap(turn: boolean) {
		dragging = false;
		offset = 0;
		if (turn && other && current) {
			keep([current.id, other.id]);
			const { id, side } = other;
			other = { id: current.id, side: -side };
			picked = id;
		}
		clearTimeout(settle);
		settle = setTimeout(() => (other = undefined), SNAP_MS);
	}

	/** Shows the next widget, for a tap on the handle. */
	async function next() {
		if (sliding) return;
		dragging = true;
		bring(1);
		await tick();
		// Lay it out below first, so that it slides in from there.
		void root.offsetHeight;
		if (other) snap(true);
	}

	const find = (list: TouchList) => [...list].find(({ identifier }) => identifier === touch?.id);

	function start(e: TouchEvent) {
		// Two fingers turn the page.
		if (e.touches.length > 1) return cancel();
		if (!stacked || !current) return;
		const path = e.composedPath();
		const { identifier: id, clientX: x, clientY: y } = e.changedTouches[0];
		touch = {
			id,
			pointer,
			path: path.slice(0, path.indexOf(root)).filter((el) => el instanceof Element),
			x,
			y,
			t: e.timeStamp
		};
		// Mount the neighbors now, so that they do not come in blank.
		keep([1, -1].flatMap((side) => besideInStack(stack, current.id, side)?.id ?? []));
		if (hasHandle(current.widget)) aboutToMove();
	}

	/**
	 * The first move decides who gets the touch. The browser starts to scroll after that, unless
	 * the move is canceled. So this must not be a passive listener.
	 */
	function move(e: TouchEvent) {
		const at = touch && find(e.changedTouches);
		if (!touch || !at) return;
		if (touch.from === undefined) {
			const dx = at.clientX - touch.x;
			const dy = at.clientY - touch.y;
			if (Math.max(Math.abs(dx), Math.abs(dy)) <= SLOP_PX) return;
			if (Math.abs(dx) >= Math.abs(dy) || !isFreeSwipe(touch.path, dy)) {
				touch = null;
				return;
			}
			touch.from = touch.y + Math.sign(dy) * SLOP_PX;
			// The widget under the finger loses it, so it gets no click.
			if (touch.pointer !== undefined) root.setPointerCapture(touch.pointer);
			clearTimeout(settle);
			dragging = true;
		}
		if (e.cancelable) e.preventDefault();
		offset = at.clientY - touch.from;
		bring(offset < 0 ? 1 : -1);
	}

	function end(e: TouchEvent) {
		const at = touch && find(e.changedTouches);
		if (!touch || !at) return;
		if (touch.from !== undefined) {
			const speed = Math.abs(offset) / Math.max(1, e.timeStamp - touch.t);
			snap(Math.abs(offset) > height * COMMIT_RATIO || speed > FLICK_PX_PER_MS);
		}
		touch = null;
	}

	function cancel() {
		if (touch?.from !== undefined) snap(false);
		touch = null;
	}

	function listen(el: HTMLElement) {
		const down = (e: PointerEvent) => {
			if (e.pointerType === 'touch') pointer = e.pointerId;
		};
		el.addEventListener('pointerdown', down, { capture: true });
		el.addEventListener('touchstart', start, { passive: true });
		el.addEventListener('touchmove', move, { passive: false });
		el.addEventListener('touchend', end);
		el.addEventListener('touchcancel', cancel);
		return () => {
			el.removeEventListener('pointerdown', down, { capture: true });
			el.removeEventListener('touchstart', start);
			el.removeEventListener('touchmove', move);
			el.removeEventListener('touchend', end);
			el.removeEventListener('touchcancel', cancel);
		};
	}
</script>

<div
	bind:this={root}
	bind:clientHeight={height}
	{@attach listen}
	class="relative overflow-hidden rounded-xl"
	style={cellStyle(area)}
>
	{#each mounted as context (context.id)}
		{@const here = context.id === current?.id}
		{@const beside = context.id === other?.id}
		<AreaCard
			{context}
			{started}
			paused={paused || !(here || beside || context.whenBusy)}
			hidden={!here && !beside}
			handle={hasHandle(context.widget)}
			y={here ? offset : beside ? offset + other!.side * (height + GAP) : height + GAP}
			slide={dragging || !sliding ? 'none' : SNAP}
		/>
	{/each}
	{#if stacked && current}
		{#if hasHandle(current.widget)}
			<!-- A native view takes the touches on its card, so this strip takes the swipes. -->
			<button class="absolute inset-y-0 right-0 w-8" aria-label="Next widget" onclick={next}
			></button>
		{/if}
		<!-- One dot for each widget of the stack. The current one is lit. -->
		<div
			class={[
				'pointer-events-none absolute top-1/2 grid -translate-y-1/2 transition-opacity duration-300',
				hasHandle(current.widget) ? 'right-3 gap-2' : 'right-1 gap-1',
				sliding || hasHandle(current.widget) ? 'opacity-100' : 'opacity-50'
			]}
			aria-hidden="true"
		>
			{#each stack as { id } (id)}
				<span
					class={[
						'rounded-full',
						hasHandle(current.widget) ? 'size-2' : 'size-1.5',
						id === current.id ? 'bg-primary' : 'bg-muted-foreground/60'
					]}
				></span>
			{/each}
		</div>
	{/if}
</div>
