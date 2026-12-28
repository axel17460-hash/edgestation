<!-- A small card low on the Edge with a question. It leaves the rest free, so the user can ignore it. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import { overlay } from '#lib/widgets/webview/motion.ts';

	let { text, children }: { text: Snippet; children: Snippet } = $props();
</script>

<!-- Web views draw above the page, so they leave a hole for the card (see `overlay`). -->
<div
	{@attach overlay}
	role="alertdialog"
	aria-labelledby="edge-card-text"
	class="fixed bottom-8 left-1/2 z-40 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center justify-end gap-x-8 gap-y-4 rounded-3xl border bg-card/95 p-4 pl-8 shadow-lg backdrop-blur-md"
	transition:fade={{ duration: 150 }}
>
	<p id="edge-card-text" class="min-w-0 text-2xl">{@render text()}</p>
	<div class="flex shrink-0 gap-3">{@render children()}</div>
</div>
