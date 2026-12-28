<!--
	A page to arrange, with a finger or a mouse. Drag a widget to move it. Pull a line between two
	widgets, or tap one and pull any of its sides. The others make room (see `arrange.ts`), and those
	that find none go to `aside`, as does a widget dragged below the page. For a new widget, the user picks one or more places with a tap, or drops it where it
	goes. The Edge and Settings both show it.
-->
<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import {
		drop,
		fill,
		freeAround,
		gripsOf,
		joined,
		move,
		resize,
		type Grip,
		type Edge
	} from '#lib/layout/arrange.ts';
	import { isFree, overlaps } from '#lib/layout/grid.ts';
	import { comesAndGoes } from '#lib/layout/moments.ts';
	import type { GridSize, Placement, Rect } from '#lib/layout/types.ts';
	import { removeIn } from '#lib/lists.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';

	let {
		grid,
		items,
		aside,
		large = false,
		onchange,
		waiting = $bindable(),
		picked = $bindable(0),
		single = $bindable(),
		extra
	}: {
		grid: GridSize;
		items: Placement[];
		/** The widgets that have no place on the page now. */
		aside: Placement[];
		/** For the Edge, where a finger needs more room than a mouse. */
		large?: boolean;
		/** Gets the new places after each change. */
		onchange: (items: Placement[], aside: Placement[]) => void;
		/** A new widget that goes where the user taps next. */
		waiting?: Placement;
		/** How many places the user picked for new widgets. */
		picked?: number;
		/** The picked widget, if it is only one. */
		single?: Placement;
		/** More to show on each widget. */
		extra?: Snippet<[Placement]>;
	} = $props();

	/** A press that moves less than this is a tap. */
	const TAP_PX = 14;

	interface Drag {
		pointer: number;
		/** Where the finger went down. */
		x: number;
		y: number;
		/** The places before the drag, and as they would be after it. */
		before: Placement[];
		after?: Placement[];
		moved: boolean;
		/** The widget under the finger, and where on it the finger is, in px. */
		block?: { item: Placement; fresh: boolean; dx: number; dy: number; left: number; top: number };
		/** The finger is below the page, so the widget leaves. */
		out?: boolean;
		/** `own` is a side of the picked widget, and not a line between two. */
		grip?: Grip & { by: number; own: boolean };
	}

	let board: HTMLElement;
	let drag = $state.raw<Drag>();

	/* The places that the user picked. Each is a widget or free space. */

	let chosen = $state.raw<Rect[]>([]);
	const isSame = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
	/** Without those that changed since. */
	const spots = $derived(
		chosen.filter((spot) => items.some((item) => isSame(item, spot)) || isFree(items, spot))
	);
	/** Where new widgets go, in this order. Places that make a rectangle are one. */
	const targets = $derived(joined(spots));
	$effect(() => {
		picked = targets.length;
		single = mine;
	});
	const cellAt = (event: MouseEvent) => {
		const { left, top, cell } = measure();
		return { x: (event.clientX - left) / cell.w, y: (event.clientY - top) / cell.h };
	};

	/** A tap on the page puts the waiting widget there, or picks the place. */
	function tap(event: MouseEvent) {
		const { x, y } = cellAt(event);
		if (waiting) {
			const item = waiting;
			waiting = undefined;
			save(drop(grid, items, item, x, y));
			return;
		}
		const cell = {
			x: Math.max(0, Math.min(grid.cols - 1, Math.floor(x))),
			y: Math.max(0, Math.min(grid.rows - 1, Math.floor(y)))
		};
		const has = (rect: Rect) => overlaps(rect, { ...cell, w: 1, h: 1 });
		const before = spots.filter((spot) => !has(spot));
		if (before.length < spots.length) {
			chosen = before;
			return;
		}
		const spot = items.find(has) ?? freeAround(grid, [...items, ...spots], cell.x, cell.y);
		if (spot) chosen = [...spots, { x: spot.x, y: spot.y, w: spot.w, h: spot.h }];
	}

	/** True for a second tap on the same new widget, which has a new id each time. */
	const isAgain = (item: Placement) =>
		waiting?.widget === item.widget &&
		![item.id, waiting.id].some((id) => aside.some((a) => a.id === id));

	/** Puts a new widget in the next picked place. Without one, it waits for a tap. */
	export function offer(item: Placement) {
		const target = targets[0];
		if (!target) {
			waiting = waiting?.id === item.id || isAgain(item) ? undefined : item;
			return;
		}
		chosen = spots.filter((spot) => !overlaps(spot, target));
		save(fill(items, item, target));
	}

	const manifests = $derived(new Map(installed.current.map((widget) => [widget.id, widget])));
	const gap = $derived(large ? 12 : 4);
	const now = $derived(drag?.after ?? items);
	const held = $derived(drag?.moved ? drag.block : undefined);
	/** The widgets to draw. The one under the finger stays, also while its place goes away. */
	const drawn = $derived.by(() => {
		const list = held && !now.some(({ id }) => id === held.item.id) ? [...now, held.item] : now;
		// In a fixed order, so that a new place moves an element and does not make a new one.
		return [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
	});
	const hole = $derived(held && !drag?.out && now.find(({ id }) => id === held.item.id));
	/** The picked widget, if it is only one. */
	const mine = $derived(
		spots.length === 1 ? items.find((item) => isSame(item, spots[0])) : undefined
	);
	/** The lines, without those along the picked widget, which has its own. */
	const grips = $derived.by(() => {
		if (drag) return [];
		const all = gripsOf(grid, items);
		const one = mine;
		if (!one) return all;
		return all.filter(({ side, x, y, length }) => {
			const along = upright(side)
				? overlaps({ x: x - 1, y, w: 2, h: length }, one)
				: overlaps({ x, y: y - 1, w: length, h: 2 }, one);
			return !along;
		});
	});
	const SIDES = ['left', 'right', 'top', 'bottom'] as const;
	const own = $derived(
		mine && !drag && !waiting
			? SIDES.map((side): Grip => {
					const { id, x, y, w, h } = mine;
					return {
						...{ id, side },
						x: side === 'right' ? x + w : x,
						y: side === 'bottom' ? y + h : y,
						length: upright(side) ? h : w
					};
				})
			: []
	);

	const across = (cells: number) => `(100% + ${gap}px) * ${cells / grid.cols}`;
	const down = (cells: number) => `(100% + ${gap}px) * ${cells / grid.rows}`;
	const place = ({ x, y, w, h }: Rect) =>
		`left:calc(${across(x)});top:calc(${down(y)});` +
		`width:calc(${across(w)} - ${gap}px);height:calc(${down(h)} - ${gap}px)`;
	const lift = (block: NonNullable<Drag['block']>) => {
		if (block.fresh) {
			// Small, so that the place where it goes stays in view.
			const [w, h] = small;
			return `left:${block.left}px;top:${block.top}px;width:${w}px;height:${h}px`;
		}
		const { w, h } = block.item;
		return `${place({ x: 0, y: 0, w, h })};left:${block.left}px;top:${block.top}px`;
	};
	const small = $derived(large ? [220, 160] : [92, 64]);
	const upright = (side: Edge) => side === 'left' || side === 'right';
	/** The box that takes the finger, around the line in the gap between two widgets. */
	const reach = $derived(large ? 32 : 10);
	const line = ({ side, x, y, length }: Grip) =>
		upright(side)
			? `left:calc(${across(x)} - ${gap / 2 + reach}px);width:${2 * reach}px;top:calc(${down(y)});height:calc(${down(length)} - ${gap}px)`
			: `top:calc(${down(y)} - ${gap / 2 + reach}px);height:${2 * reach}px;left:calc(${across(x)} + ${reach}px);width:calc(${across(length)} - ${gap + 2 * reach}px)`;

	/** The line of a side lies in the widget, so that it is on the page also at the border. */
	const inside = (side: Edge) => {
		const by = (gap / 2 + (large ? 14 : 5)) * (side === 'left' || side === 'top' ? 1 : -1);
		return upright(side) ? `translateX(${by}px)` : `translateY(${by}px)`;
	};

	function measure() {
		const box = board.getBoundingClientRect();
		return {
			...{ left: box.left, top: box.top, bottom: box.bottom },
			cell: { w: (box.width + gap) / grid.cols, h: (box.height + gap) / grid.rows }
		};
	}

	const same = (a: Placement[], b: Placement[]) =>
		a.length === b.length &&
		a.every((item) => {
			const other = b.find(({ id }) => id === item.id);
			return (['x', 'y', 'w', 'h'] as const).every((key) => other?.[key] === item[key]);
		});
	/** Saves the new places. A widget that has none goes aside, or away if it is `gone`. */
	function save(next: Placement[] | undefined, gone?: string) {
		if (!next || same(next, items)) return;
		const left = [...aside, ...items].filter(
			({ id }) => id !== gone && !next.some((item) => item.id === id)
		);
		onchange(next, left);
	}

	/** Starts to move widget `id`. The Edge calls it for a finger that is on the page already. */
	export function grab(id: string, at: { pointerId: number; clientX: number; clientY: number }) {
		const item = items.find((item) => item.id === id);
		if (!item || drag) return;
		const { left, top, cell } = measure();
		const { clientX: x, clientY: y } = at;
		const [dx, dy] = [x - left - item.x * cell.w, y - top - item.y * cell.h];
		start({
			...{ pointer: at.pointerId, x, y, before: items, moved: false },
			block: { item, fresh: false, dx, dy, left: item.x * cell.w, top: item.y * cell.h }
		});
	}

	/** Brings in a new widget under the finger, for example from a list below the page. */
	export function bring(item: Placement, at: PointerEvent) {
		if (drag) return;
		waiting = undefined;
		const { clientX: x, clientY: y } = at;
		const [dx, dy] = small.map((size) => size / 2);
		const block = { item, fresh: true, left: 0, top: 0, dx, dy };
		start({ pointer: at.pointerId, x, y, before: items, moved: true, block });
		follow(at);
	}

	/* The finger. The window gets it, because the element under it can go away. */

	let stop: (() => void) | undefined;
	$effect(() => () => stop?.());

	function start(next: Drag) {
		drag = next;
		const options = { capture: true, passive: false };
		// The browser must not scroll, and the widget under the page must not swipe.
		const still = (event: Event) => {
			if (event.cancelable) event.preventDefault();
			event.stopPropagation();
		};
		window.addEventListener('pointermove', follow, options);
		window.addEventListener('pointerup', end, options);
		window.addEventListener('pointercancel', end, options);
		window.addEventListener('touchmove', still, options);
		stop = () => {
			window.removeEventListener('pointermove', follow, options);
			window.removeEventListener('pointerup', end, options);
			window.removeEventListener('pointercancel', end, options);
			window.removeEventListener('touchmove', still, options);
			stop = undefined;
		};
	}

	function follow(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointer) return;
		const { clientX, clientY } = event;
		const [dx, dy] = [clientX - drag.x, clientY - drag.y];
		const { left, top, bottom, cell } = measure();
		if (drag.grip) {
			const { id, side } = drag.grip;
			const by = upright(side) ? dx : dy;
			const cells = Math.round(by / (upright(side) ? cell.w : cell.h));
			const out = side === 'left' || side === 'top' ? -cells : cells;
			const after = resize(grid, drag.before, id, side, out, !drag.grip.own);
			drag = { ...drag, moved: true, after, grip: { ...drag.grip, by } };
			return;
		}
		const { block } = drag;
		if (!block || (!drag.moved && Math.hypot(dx, dy) < TAP_PX)) return;
		const at = { left: clientX - left - block.dx, top: clientY - top - block.dy };
		const out = clientY > bottom + gap;
		const { item, fresh } = block;
		let after: Placement[] | undefined;
		if (fresh) {
			const [x, y] = [(clientX - left) / cell.w, (clientY - top) / cell.h];
			const inside = ({ x: a, y: b, w, h }: Rect) => x >= a && x < a + w && y >= b && y < b + h;
			const target = targets.find(inside);
			if (out) after = drag.before;
			else if (target) after = fill(drag.before, item, target);
			else after = drop(grid, drag.before, item, x, y);
		} else if (out) after = removeIn(drag.before, item.id);
		else {
			const [x, y] = [at.left / cell.w, at.top / cell.h];
			after = move(grid, drag.before, item, x, y);
		}
		drag = { ...drag, moved: true, out, after, block: { ...block, ...at } };
	}

	function end(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointer) return;
		const { moved, after, block, grip } = drag;
		// The picked widget stays picked, so that the user can pull its next side.
		const id = grip?.id ?? block?.item.id;
		const next = moved && id === mine?.id ? after?.find((item) => item.id === id) : undefined;
		stop?.();
		drag = undefined;
		if (event.type === 'pointercancel') return;
		if (moved) {
			save(after);
			if (next) chosen = [{ x: next.x, y: next.y, w: next.w, h: next.h }];
		} else if (block) tap(event);
	}

	function press(event: PointerEvent, item: Placement) {
		if (event.button !== 0 || (event.target as Element).closest('[data-keep]')) return;
		event.preventDefault();
		grab(item.id, event);
	}

	function pull(event: PointerEvent, grip: Grip, own = false) {
		if (event.button !== 0 || drag) return;
		event.preventDefault();
		const { pointerId: pointer, clientX: x, clientY: y } = event;
		start({ pointer, x, y, before: items, moved: false, grip: { ...grip, by: 0, own } });
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="relative size-full touch-none select-none" style:padding="{gap}px">
	<div bind:this={board} class="relative size-full">
		<div
			class="absolute inset-0 grid"
			style:gap="{gap}px"
			style:grid-template-columns="repeat({grid.cols},1fr)"
			style:grid-template-rows="repeat({grid.rows},1fr)"
			aria-hidden="true"
			onclick={tap}
		>
			{#each { length: grid.cols * grid.rows }, i (i)}
				<span class="rounded-sm bg-muted/40"></span>
			{/each}
		</div>
		{#if !drag}
			{#each targets as spot, i (`${spot.x} ${spot.y}`)}
				<div
					class={[
						'pointer-events-none absolute z-12 border-dashed border-amber-400',
						large ? 'rounded-xl border-4' : 'rounded-md border-2',
						i === 0 ? 'bg-amber-400/20' : 'bg-amber-400/5'
					]}
					style={place(spot)}
					data-spot
				></div>
			{/each}
		{/if}
		{#if hole}
			<div
				class="absolute rounded-xl border-2 border-dashed border-primary bg-primary/10 transition-all duration-150"
				style={place(hole)}
			></div>
		{/if}
		{#each drawn as item (item.id)}
			{@const lifted = held?.item.id === item.id}
			{@const others = [...(item.above ?? []), ...(item.below ?? [])]}
			<div
				class={[
					'absolute grid cursor-grab place-items-center border bg-[color-mix(in_oklab,var(--primary)_12%,var(--background))] active:cursor-grabbing',
					large ? 'rounded-xl' : 'rounded-md',
					lifted && held?.fresh && 'pointer-events-none',
					waiting && 'cursor-copy',
					lifted
						? 'z-30 border-primary shadow-2xl shadow-black/60'
						: 'z-10 border-primary/50 transition-all duration-150 motion-reduce:transition-none',
					lifted && drag?.out && 'opacity-40'
				]}
				style={lifted && held ? lift(held) : place(item)}
				data-placement={item.id}
				onpointerdown={(event) => press(event, item)}
			>
				<span
					class={[
						'pointer-events-none grid max-w-full justify-items-center text-center',
						large ? 'gap-3 px-4 text-2xl' : 'gap-1.5 px-1 text-xs'
					]}
				>
					<WidgetGlyph
						widget={item.widget}
						class={['bg-primary', large ? 'size-14' : 'size-6'].join(' ')}
					/>
					<span class="max-w-full truncate font-medium">{widgetName(item.widget)}</span>
					{#if comesAndGoes(item, manifests)}
						<span class={['text-muted-foreground', large && 'text-lg']}>Comes and goes</span>
					{/if}
					{#if large && others.length}
						<span class="max-w-full truncate text-lg text-muted-foreground">
							+ {others.map(({ widget }) => widgetName(widget)).join(', ')}
						</span>
					{/if}
				</span>
				{@render extra?.(item)}
				<button
					type="button"
					data-keep
					class={[
						'absolute top-0 right-0 z-20 grid cursor-pointer place-items-center',
						large ? 'size-18' : 'size-7',
						drag && 'invisible'
					]}
					aria-label="Remove {widgetName(item.widget)}"
					onclick={() => save(removeIn(items, item.id), item.id)}
				>
					<span
						class={[
							'grid place-items-center rounded-full bg-secondary text-secondary-foreground',
							large ? 'size-12' : 'size-5 hover:bg-destructive hover:text-white'
						]}
					>
						<X class={large ? 'size-7' : 'size-3.5'} />
					</span>
				</button>
			</div>
		{/each}
		{#if drag?.grip}
			{@const { grip } = drag}
			<div
				class="pointer-events-none absolute z-30 grid place-items-center"
				style={line(grip)}
				style:transform={upright(grip.side)
					? `translateX(${grip.by}px)`
					: `translateY(${grip.by}px)`}
			>
				<span
					class={['rounded-full bg-primary', upright(grip.side) ? 'h-full w-1.5' : 'h-1.5 w-full']}
				></span>
			</div>
		{/if}
		{#each own as grip (grip.side)}
			<div
				class={[
					'absolute z-20 grid place-items-center',
					upright(grip.side) ? 'cursor-ew-resize' : 'cursor-ns-resize'
				]}
				style="{line(grip)};transform:{inside(grip.side)}"
				style:clip-path={upright(grip.side) ? 'inset(20% 0)' : 'inset(0 20%)'}
				data-side={grip.side}
				onpointerdown={(event) => pull(event, grip, true)}
			>
				<span
					class={[
						'rounded-full bg-amber-400 shadow-lg',
						upright(grip.side)
							? large
								? 'h-24 max-h-2/5 w-3'
								: 'h-7 max-h-2/5 w-1.5'
							: large
								? 'h-3 w-24 max-w-2/5'
								: 'h-1.5 w-7 max-w-2/5'
					]}
				></span>
			</div>
		{/each}
		{#each grips as grip (`${grip.id} ${grip.side}`)}
			<!-- The X and the settings of a widget stay above the lines. -->
			<div
				class={[
					'absolute z-15 grid place-items-center',
					upright(grip.side) ? 'cursor-ew-resize' : 'cursor-ns-resize'
				]}
				style={line(grip)}
				data-grip="{grip.id} {grip.side}"
				onpointerdown={(event) => pull(event, grip)}
			>
				<span
					class={[
						'rounded-full bg-foreground shadow-lg',
						upright(grip.side)
							? large
								? 'h-24 max-h-3/5 w-2.5'
								: 'h-7 max-h-3/5 w-1'
							: large
								? 'h-2.5 w-24 max-w-3/5'
								: 'h-1 w-7 max-w-3/5'
					]}
				></span>
			</div>
		{/each}
	</div>
</div>
