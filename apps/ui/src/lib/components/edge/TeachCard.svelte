<!-- The question of the Edge when something starts that it does not know yet (see `Teach`). -->
<script lang="ts">
	import { fade } from 'svelte/transition';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { capital } from '#lib/layout/swaps.ts';
	import { overlay } from '#lib/widgets/webview/motion.ts';

	let {
		what,
		onnever,
		onlater,
		onchoose
	}: {
		/** What goes on, such as `a video plays`. */
		what: string;
		/** Without it, the user can not press the button. The tutorial only shows it. */
		onnever?: () => void;
		onlater?: () => void;
		onchoose: () => void;
	} = $props();

	/** Large buttons, for a finger on the Edge. */
	const BUTTON = 'h-16 shrink-0 rounded-2xl px-7 text-xl';
</script>

<!-- Web views draw above the page, so they leave a hole for the card (see `overlay`). -->
<div
	{@attach overlay}
	role="alertdialog"
	aria-labelledby="teach-title"
	class="fixed bottom-8 left-1/2 z-40 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-8 rounded-3xl border bg-card/95 p-4 pl-8 shadow-lg backdrop-blur-md"
	transition:fade={{ duration: 150 }}
>
	<p id="teach-title" class="min-w-0 truncate text-2xl">
		<strong class="font-semibold">{capital(what)}.</strong> Show something for it?
	</p>
	<div class="flex shrink-0 gap-3">
		<Button variant="ghost" class={BUTTON} disabled={!onnever} onclick={onnever}>
			Don't ask again
		</Button>
		<Button variant="outline" class={BUTTON} disabled={!onlater} onclick={onlater}>Not now</Button>
		<Button class={BUTTON} onclick={onchoose}>Choose</Button>
	</div>
</div>
