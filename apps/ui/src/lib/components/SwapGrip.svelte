<script lang="ts">
	import { gridPitch, trackCellDrag } from '#lib/layout/drag.ts';
	import type { GridSize } from '#lib/layout/types.ts';
	import type { SwapDraft } from '#lib/state/swap-draft.svelte.ts';

	/** The line between widget `id` and the one on its right. A drag gives space from one to the other. */
	let {
		draft,
		id,
		grid,
		large = false
	}: {
		draft: SwapDraft;
		id: string;
		grid: GridSize;
		/** For a finger on the Edge. */
		large?: boolean;
	} = $props();

	function start(event: PointerEvent) {
		if (event.button !== 0) return;
		event.stopPropagation();
		const page = (event.currentTarget as HTMLElement).closest<HTMLElement>('.grid');
		if (!page) return;
		const move = draft.moveLine(id);
		trackCellDrag(event, gridPitch(page, grid), move, (done) => done || move(0));
	}
	function key(event: KeyboardEvent) {
		const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
		if (!by) return;
		event.preventDefault();
		draft.moveLine(id)(by);
	}
</script>

<button
	type="button"
	class={[
		'absolute inset-y-0 right-0 z-20 grid cursor-col-resize touch-none place-items-center outline-none focus-visible:ring-3 focus-visible:ring-ring',
		large ? 'w-14 justify-items-end pr-1' : 'w-4 justify-items-end pr-0.5'
	]}
	aria-label="Move the line between the two widgets"
	onpointerdown={start}
	onclick={(event) => event.stopPropagation()}
	onkeydown={key}
>
	<span class={['rounded-full bg-foreground', large ? 'h-24 w-2.5' : 'h-8 w-1']}></span>
</button>
