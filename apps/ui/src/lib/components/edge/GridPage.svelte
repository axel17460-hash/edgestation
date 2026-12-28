<script lang="ts">
	import { tick } from 'svelte';
	import { gridStyle } from '#lib/layout/grid.ts';
	import { stackOf } from '#lib/layout/stacks.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { createPause } from '#lib/widgets/api/timers.ts';
	import { layoutChanged } from '#lib/widgets/webview/motion.ts';
	import { scrollOnSliders } from './scroll-on-sliders.ts';
	import WidgetStack from './WidgetStack.svelte';
	import WidgetSlot from './WidgetSlot.svelte';

	let {
		page,
		paused
	}: {
		page: Page;
		paused: boolean;
	} = $props();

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

	// In a fixed order, because a move in the document reloads the frames of a widget.
	const items = $derived([...page.items].sort((a, b) => (a.id < b.id ? -1 : 1)));

	// A widget that moves or grows turns no page, so tell the native views.
	$effect(() => {
		void items;
		void tick().then(layoutChanged);
	});
</script>

<section
	{@attach scrollOnSliders}
	class="grid size-full shrink-0 gap-3 p-3 [content-visibility:auto]"
	style={gridStyle(page)}
	aria-label={page.name}
>
	{#each items as item (item.id)}
		{#if stackOf(item).length > 1}
			<WidgetStack {item} {paused} {started} />
		{:else}
			<WidgetSlot {item} {pause} {started} />
		{/if}
	{/each}
</section>
