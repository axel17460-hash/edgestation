<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { beside, type Side } from '#lib/layout/stacks.ts';
	import { cellStyle } from '#lib/layout/grid.ts';
	import type { Placement } from '#lib/layout/types.ts';
	import { widgetName } from '#lib/widgets/installed.svelte.ts';

	/**
	 * The widgets above and below `item` on the page editor, at its top and bottom edge. A side
	 * without one has a button to add it.
	 */
	let {
		item,
		rows,
		onadd,
		onremove,
		onselect
	}: {
		item: Placement;
		/** The number of rows of the page. */
		rows: number;
		onadd: (side: Side) => void;
		onremove: (id: string) => void;
		onselect: (id: string) => void;
	} = $props();

	const name = $derived(widgetName(item.widget));
	const swipe = { above: 'swipe down', below: 'swipe up' };

	/**
	 * At the edge of the page, the tab is out of the page. Between two widgets, it is inside its
	 * own widget. At the top it is then below the buttons of the widget.
	 */
	const place = (side: Side) =>
		side === 'above'
			? item.y === 0
				? 'inset-x-0 bottom-full mb-1.5'
				: 'inset-x-4 top-6'
			: item.y + item.h === rows
				? 'inset-x-0 top-full mt-1.5'
				: 'inset-x-4 bottom-1';
</script>

<div class="pointer-events-none relative z-10" style={cellStyle(item)}>
	{#each ['above', 'below'] as const as side (side)}
		{@const widgets = beside(item, side)}
		<div class={['pointer-events-auto absolute flex h-5 gap-1 text-xs', place(side)]}>
			{#each widgets as widget (widget.id)}
				<div
					class="flex min-w-0 flex-1 items-center rounded-sm border border-primary/50 bg-[color-mix(in_oklab,var(--primary)_15%,var(--background))]"
				>
					<button
						class="min-w-0 flex-1 truncate px-1"
						title="{widgetName(widget.widget)}: {swipe[side]} to see it"
						onclick={() => onselect(widget.id)}
					>
						{widgetName(widget.widget)}
					</button>
					<button
						class="shrink-0 rounded-sm p-0.5 hover:bg-destructive/20 hover:text-destructive"
						aria-label="Remove {widgetName(widget.widget)} from {side} {name}"
						title="Remove"
						onclick={() => onremove(widget.id)}
					>
						<X class="size-3" />
					</button>
				</div>
			{:else}
				<button
					class="flex flex-1 items-center justify-center rounded-sm border border-dashed border-muted-foreground/40 text-muted-foreground hover:border-primary hover:text-foreground"
					aria-label="Add a widget {side} {name}"
					title="Add a widget {side}: {swipe[side]} to see it"
					onclick={() => onadd(side)}
				>
					<Plus class="size-3" />
				</button>
			{/each}
		</div>
	{/each}
</div>
