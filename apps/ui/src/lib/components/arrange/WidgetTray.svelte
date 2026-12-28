<!--
	The widgets to add to a page: a tap picks one, and a drag brings it to a place. First come those
	that lost their place on the page.
-->
<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { untrack } from 'svelte';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import type { Placement } from '#lib/layout/types.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';

	let {
		items,
		aside,
		make,
		large = false,
		waiting,
		onpick,
		onbring,
		ondrop
	}: {
		/** The widgets of the page. The others come first in the list. */
		items: Placement[];
		aside: Placement[];
		/** Makes a new placement of a widget. */
		make: (widget: string) => Placement;
		large?: boolean;
		/** The one that goes where the user taps next. */
		waiting?: Placement;
		onpick: (item: Placement) => void;
		onbring: (item: Placement, event: PointerEvent) => void;
		/** Takes away one of `aside`. */
		ondrop: (id: string) => void;
	} = $props();

	/** A finger on the Edge pulls a widget up out of the row. Along the row, it scrolls. */
	const PULL_PX = 24;

	// They keep their order while the user adds some.
	const here = untrack(() => new Set(items.map(({ widget }) => widget)));
	const widgets = $derived.by(() => {
		const all = installed.current.filter((widget) => !widget.error);
		return [...all.filter(({ id }) => !here.has(id)), ...all.filter(({ id }) => here.has(id))];
	});

	let press: { id: number; x: number; y: number; get: () => Placement } | undefined;
	/** True after a drag, so that its end adds no second widget. */
	let brought = false;

	function down(event: PointerEvent, get: () => Placement) {
		if (event.button !== 0) return;
		brought = false;
		press = { id: event.pointerId, x: event.clientX, y: event.clientY, get };
	}
	function move(event: PointerEvent) {
		if (event.pointerId !== press?.id) return;
		const [dx, dy] = [event.clientX - press.x, event.clientY - press.y];
		const far = large ? -dy > PULL_PX && -dy > Math.abs(dx) / 2 : Math.hypot(dx, dy) > 6;
		if (!far) return;
		brought = true;
		onbring(press.get(), event);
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
	{#each aside as item (item.id)}
		<div class="relative shrink-0">
			{@render chip(
				item.widget,
				widgetName(item.widget),
				() => item,
				waiting?.id === item.id,
				true
			)}
			<button
				type="button"
				class={[
					'absolute top-0 right-0 grid cursor-pointer place-items-center',
					large ? 'size-14' : 'size-6'
				]}
				aria-label="Take {widgetName(item.widget)} away"
				onclick={() => ondrop(item.id)}
			>
				<span
					class={[
						'grid place-items-center rounded-full bg-secondary text-secondary-foreground',
						large ? 'size-9' : 'size-4.5 hover:bg-destructive hover:text-white'
					]}
				>
					<X class={large ? 'size-5' : 'size-3'} />
				</span>
			</button>
		</div>
	{/each}
	{#each widgets as { id, name } (id)}
		{@const own = aside.some((item) => item.id === waiting?.id)}
		{@render chip(id, name, () => make(id), waiting?.widget === id && !own)}
	{/each}
</div>

{#snippet chip(id: string, name: string, get: () => Placement, on: boolean, lost = false)}
	<button
		type="button"
		class={[
			'grid shrink-0 cursor-grab place-content-center justify-items-center rounded-xl border text-center outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50',
			large ? 'h-28 w-34 gap-2 px-2 text-lg leading-tight' : 'h-16 w-24 gap-1 px-1 text-xs',
			lost && 'border-2 border-dashed border-amber-400',
			on ? 'border-amber-400 bg-amber-400/25' : 'bg-card'
		]}
		aria-label={lost ? `Put ${name} back` : `Add ${name}`}
		aria-pressed={on}
		onpointerdown={(event) => down(event, get)}
		onclick={() => !brought && onpick(get())}
	>
		<WidgetGlyph widget={id} class={['bg-primary', large ? 'size-10' : 'size-5'].join(' ')} />
		<span class="line-clamp-2 max-w-full">{name}</span>
	</button>
{/snippet}
