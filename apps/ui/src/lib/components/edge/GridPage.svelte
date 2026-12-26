<script lang="ts">
	import { gridStyle } from '#lib/layout/grid.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { createPause } from '#lib/widgets/api/timers.ts';
	import { isArea, shareSpace, shownIn } from '#lib/layout/areas.ts';
	import { openPrograms } from '#lib/programs/open.svelte.ts';
	import { isIdle } from '#lib/widgets/idle.svelte.ts';
	import { layoutChanged } from '#lib/widgets/webview/motion.ts';
	import WidgetSlot from './WidgetSlot.svelte';

	let { page, paused }: { page: Page; paused: boolean } = $props();

	// Create it once, with the page state at mount. A pause or a resume never mounts the widgets
	// again.
	// svelte-ignore state_referenced_locally
	const pause = createPause(paused);
	$effect(() => pause.set(paused));

	// The widgets mount the first time the page shows, then stay. Thus a page that nobody looks
	// at loads nothing.
	let started = $state(false);
	$effect(() => {
		if (!paused) started = true;
	});

	/** The widget that each area shows now, by the id of the area. */
	const inArea = $derived(
		new Map(
			page.items
				.filter(isArea)
				.map((area) => [area.id, shownIn(area, openPrograms.current, isIdle)] as const)
		)
	);
	const items = $derived(
		shareSpace(page.items, new Set([...inArea].flatMap(([id, shown]) => (shown ? [] : [id]))))
	);

	// A widget that shows, hides or grows moves no page, so tell the native views.
	$effect(() => {
		void items;
		layoutChanged();
	});
</script>

<section
	class="grid size-full shrink-0 gap-3 p-3 [content-visibility:auto]"
	style={gridStyle(page)}
	aria-label={page.name}
>
	{#each items as item (item.id)}
		{#if isArea(item)}
			<!-- The area shows one of its widgets, in its own cells. Without one, the cells stay empty. A
			     widget that shows only while it has something to show stays mounted, to tell when. -->
			{@const shown = inArea.get(item.id)}
			{@const { x, y, w, h } = item}
			{#each (item.contexts ?? []).filter((c) => c.whenBusy && c.widget) as context (context.id)}
				<WidgetSlot
					item={{ ...context, x, y, w, h }}
					{pause}
					{started}
					hidden={context.id !== shown?.id}
				/>
			{/each}
			{#if shown && !shown.whenBusy}
				{#key shown.id}
					<WidgetSlot item={{ ...shown, x, y, w, h }} {pause} {started} />
				{/key}
			{/if}
		{:else}
			<WidgetSlot {item} {pause} {started} />
		{/if}
	{/each}
</section>
