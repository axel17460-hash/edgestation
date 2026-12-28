<!--
	The two steps of a swap on the Edge: the user taps the widgets that leave, then the ones that come
	in. A copy of the page takes the place of the page, so that no widget takes a tap.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { describe } from '#lib/layout/swaps.ts';
	import type { Page } from '#lib/layout/types.ts';
	import type { SwapDraft } from '#lib/state/swap-draft.svelte.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { overlay } from '#lib/widgets/webview/motion.ts';
	import TeachPicture from './TeachPicture.svelte';

	let {
		page,
		draft,
		top,
		ontouch,
		oncancel,
		onkeep
	}: {
		page: Page;
		draft: SwapDraft;
		/** Shows above the page. Gets true in the second step. */
		top?: Snippet<[second: boolean]>;
		/** Runs at each touch. */
		ontouch?: () => void;
		oncancel: () => void;
		onkeep: () => void;
	} = $props();

	/** Large buttons, for a finger on the Edge. */
	const BUTTON = 'h-16 shrink-0 rounded-2xl px-7 text-xl';

	let second = $state(false);
	const manifests = $derived(new Map(installed.current.map((manifest) => [manifest.id, manifest])));
	const what = $derived(draft.when && describe(draft.when, manifests));
</script>

<div
	{@attach overlay}
	role="alertdialog"
	aria-labelledby="teach-title"
	class="fixed inset-0 z-40 flex flex-col bg-background"
	transition:fade={{ duration: 150 }}
	onpointerdowncapture={ontouch}
>
	{@render top?.(second)}
	{#if second}
		<TeachPicture {page} items={draft.shown} grips={draft} />
	{:else}
		<TeachPicture {page} items={draft.asIs} ontoggle={(id) => draft.toggle(id)} />
	{/if}
	<div class="flex items-center gap-4 border-t bg-card p-4 pl-8">
		<p id="teach-title" class="shrink-0 text-2xl">
			{#if second}
				Tap what comes in.
			{:else}
				Tap the widgets that should leave while <strong class="font-semibold">{what}</strong>.
			{/if}
		</p>
		{#if second}
			<div
				class="flex min-w-0 flex-1 touch-pan-x [scrollbar-width:none] gap-3 overflow-x-auto py-1"
			>
				{#each draft.choices as { key, widget, on } (key)}
					<button
						type="button"
						aria-pressed={on}
						class={[
							'flex h-16 shrink-0 items-center gap-3 rounded-2xl border-2 px-5 text-xl transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring',
							on ? 'border-amber-400 bg-amber-400/20' : 'border-input'
						]}
						onclick={() => draft.pick(key)}
					>
						<WidgetGlyph {widget} class="size-7 {on ? 'bg-amber-400' : 'bg-primary'}" />
						{widgetName(widget)}
					</button>
				{/each}
			</div>
			{#if draft.full}<p class="shrink-0 text-xl text-amber-400">No room for more</p>{/if}
			<Button variant="outline" class={BUTTON} onclick={() => (second = false)}>Back</Button>
			<Button class={BUTTON} disabled={!draft.swap} onclick={onkeep}>Keep it</Button>
		{:else}
			<span class="flex-1"></span>
			<Button variant="outline" class={BUTTON} onclick={oncancel}>Cancel</Button>
			<Button class={BUTTON} disabled={!draft.takes.length} onclick={() => (second = true)}>
				Next
			</Button>
		{/if}
	</div>
</div>
