<!--
	A page to arrange, with a finger or a mouse: drag a widget to move it, pull a line to make it
	larger or smaller, drag it below the page or press X to take it away. The others make room (see
	`arrange.ts`). The Edge and Settings both show it.
-->
<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import {
		add,
		gripsOf,
		move,
		moveIn,
		remove,
		resize,
		type Grip,
		type Edge
	} from '#lib/layout/arrange.ts';
	import type { GridSize, Placement, Rect } from '#lib/layout/types.ts';
	import { widgetName } from '#lib/widgets/installed.svelte.ts';

	let {
		grid,
		items,
		large = false,
		onchange,
		onfull,
		extra
	}: {
		grid: GridSize;
		items: Placement[];
		/** For the Edge, where a finger needs more room than a mouse. */
		large?: boolean;
		/** Gets the new places after each change. */
		onchange: (items: Placement[]) => void;
		/** A new widget found no room. */
		onfull?: () => void;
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
		grip?: Grip & { by: number };
	}

	let board: HTMLElement;
	let drag = $state.raw<Drag>();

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
	const grips = $derived(drag ? [] : gripsOf(grid, items));

	const across = (cells: number) => `(100% + ${gap}px) * ${cells / grid.cols}`;
	const down = (cells: number) => `(100% + ${gap}px) * ${cells / grid.rows}`;
	const place = ({ x, y, w, h }: Rect) =>
		`left:calc(${across(x)});top:calc(${down(y)});` +
		`width:calc(${across(w)} - ${gap}px);height:calc(${down(h)} - ${gap}px)`;
	const lift = (block: NonNullable<Drag['block']>) => {
		const { w, h } = block.item;
		return `${place({ x: 0, y: 0, w, h })};left:${block.left}px;top:${block.top}px`;
	};
	const upright = (side: Edge) => side === 'left' || side === 'right';
	/** The box that takes the finger, around the line in the gap between two widgets. */
	const reach = $derived(large ? 32 : 10);
	const line = ({ side, x, y, length }: Grip) =>
		upright(side)
			? `left:calc(${across(x)} - ${gap / 2 + reach}px);width:${2 * reach}px;top:calc(${down(y)});height:calc(${down(length)} - ${gap}px)`
			: `top:calc(${down(y)} - ${gap / 2 + reach}px);height:${2 * reach}px;left:calc(${across(x)} + ${reach}px);width:calc(${across(length)} - ${gap + 2 * reach}px)`;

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
	const save = (next: Placement[] | undefined) => {
		if (next && !same(next, items)) onchange(next);
	};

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
		const { cell } = measure();
		const { clientX: x, clientY: y } = at;
		const block = {
			...{ item, fresh: true, left: 0, top: 0 },
			...{ dx: (item.w * cell.w) / 2, dy: (item.h * cell.h) / 2 }
		};
		start({ pointer: at.pointerId, x, y, before: items, moved: true, block });
		follow(at);
	}

	/** Adds a new widget where there is room. */
	export function insert(item: Placement) {
		const next = items.length ? add(grid, items, item) : [item];
		if (next) save(next);
		else onfull?.();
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
			const after = resize(grid, drag.before, id, side, out);
			drag = { ...drag, moved: true, after, grip: { ...drag.grip, by } };
			return;
		}
		const { block } = drag;
		if (!block || (!drag.moved && Math.hypot(dx, dy) < TAP_PX)) return;
		const at = { left: clientX - left - block.dx, top: clientY - top - block.dy };
		const out = clientY > bottom + gap;
		const { item, fresh } = block;
		const [x, y] = [at.left / cell.w, at.top / cell.h];
		const after = out
			? fresh
				? drag.before
				: remove(grid, drag.before, item.id)
			: ((fresh ? moveIn : move)(grid, drag.before, item, x, y) ?? drag.after);
		drag = { ...drag, moved: true, out, after, block: { ...block, ...at } };
	}

	function end(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointer) return;
		const { moved, after, block, out } = drag;
		stop?.();
		drag = undefined;
		if (event.type === 'pointercancel' || !moved) return;
		if (block?.fresh && !out && !after?.some(({ id }) => id === block.item.id)) onfull?.();
		else save(after);
	}

	function press(event: PointerEvent, item: Placement) {
		if (event.button !== 0 || (event.target as Element).closest('[data-keep]')) return;
		event.preventDefault();
		grab(item.id, event);
	}

	function pull(event: PointerEvent, grip: Grip) {
		if (event.button !== 0 || drag) return;
		event.preventDefault();
		const { pointerId: pointer, clientX: x, clientY: y } = event;
		start({ pointer, x, y, before: items, moved: false, grip: { ...grip, by: 0 } });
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
		>
			{#each { length: grid.cols * grid.rows }, i (i)}
				<span class="rounded-sm bg-muted/40"></span>
			{/each}
		</div>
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
					onclick={() => save(remove(grid, items, item.id))}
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
