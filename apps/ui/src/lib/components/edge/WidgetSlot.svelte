<script lang="ts">
	import { getGlassCards } from '#lib/glass/cards.ts';
	import { cellStyle } from '#lib/layout/grid.ts';
	import type { Placement } from '#lib/layout/types.ts';
	import type { Pause } from '#lib/widgets/api/timers.ts';
	import WidgetHost from './WidgetHost.svelte';

	let {
		item,
		pause,
		started,
		hidden = false
	}: {
		item: Placement;
		pause: Pause;
		started: boolean;
		/** Hides the card, but keeps the widget mounted and at its size. */
		hidden?: boolean;
	} = $props();

	const glass = getGlassCards();
</script>

<!-- contain-strict keeps the layout and paint work of a widget inside its cell. -->
<div
	{@attach (card) => {
		if (glass?.on && !hidden) return glass.add(card);
	}}
	class={[
		hidden && 'invisible',
		'overflow-hidden rounded-xl text-card-foreground contain-strict',
		!glass?.on &&
			'border bg-card/[var(--widget-opacity,100%)] [backdrop-filter:var(--widget-backdrop,none)]'
	]}
	style={cellStyle(item)}
	data-placement={item.id}
>
	{#if started}
		<WidgetHost {item} {pause} />
	{/if}
</div>
