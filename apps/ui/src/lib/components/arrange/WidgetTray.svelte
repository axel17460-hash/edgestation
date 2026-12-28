<!-- The widgets to add to a page: a tap adds one, and a drag brings it to a place. -->
<script lang="ts">
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import type { Placement } from '#lib/layout/types.ts';
	import { installed } from '#lib/widgets/installed.svelte.ts';

	let {
		items,
		large = false,
		onadd,
		onbring
	}: {
		/** The widgets of the page. The others come first in the list. */
		items: Placement[];
		large?: boolean;
		onadd: (widget: string) => void;
		onbring: (widget: string, event: PointerEvent) => void;
	} = $props();

	/** A finger on the Edge pulls a widget up out of the row. Along the row, it scrolls. */
	const PULL_PX = 24;

	const widgets = $derived.by(() => {
		const here = new Set(items.map(({ widget }) => widget));
		const all = installed.current.filter((widget) => !widget.error);
		return [...all.filter(({ id }) => !here.has(id)), ...all.filter(({ id }) => here.has(id))];
	});

	let press: { id: number; x: number; y: number; widget: string } | undefined;
	/** True after a drag, so that its end adds no second widget. */
	let brought = false;

	function down(event: PointerEvent, widget: string) {
		if (event.button !== 0) return;
		brought = false;
		press = { id: event.pointerId, x: event.clientX, y: event.clientY, widget };
	}
	function move(event: PointerEvent) {
		if (event.pointerId !== press?.id) return;
		const [dx, dy] = [event.clientX - press.x, event.clientY - press.y];
		const far = large ? -dy > PULL_PX && -dy > Math.abs(dx) / 2 : Math.hypot(dx, dy) > 6;
		if (!far) return;
		brought = true;
		onbring(press.widget, event);
		press = undefined;
	}
</script>

<svelte:window
	onpointermove={move}
	onpointerup={() => (press = undefined)}
	onpointercancel={() => (press = undefined)}
/>

<div
	class={[
		'flex',
		large
			? 'min-w-0 flex-1 touch-pan-x scrollbar-none gap-3 overflow-x-auto overscroll-contain'
			: 'flex-wrap gap-2'
	]}
	role="group"
	aria-label="More widgets"
>
	{#each widgets as { id, name } (id)}
		<button
			type="button"
			class={[
				'grid shrink-0 cursor-grab place-content-center justify-items-center rounded-xl border bg-card text-center outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50',
				large ? 'h-28 w-34 gap-2 px-2 text-lg leading-tight' : 'h-16 w-24 gap-1 px-1 text-xs'
			]}
			aria-label="Add {name}"
			onpointerdown={(event) => down(event, id)}
			onclick={() => !brought && onadd(id)}
		>
			<WidgetGlyph widget={id} class={['bg-primary', large ? 'size-10' : 'size-5'].join(' ')} />
			<span class="line-clamp-2 max-w-full">{name}</span>
		</button>
	{/each}
</div>
