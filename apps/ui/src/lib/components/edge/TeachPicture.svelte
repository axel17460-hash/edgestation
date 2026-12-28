<!-- A copy of a page for `TeachSteps` and the tutorial: which widgets leave and which ones come. -->
<script lang="ts">
	import SwapGrip from '#lib/components/SwapGrip.svelte';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import { cellStyle, gridStyle } from '#lib/layout/grid.ts';
	import type { Page } from '#lib/layout/types.ts';
	import type { Shown, SwapDraft } from '#lib/state/swap-draft.svelte.ts';
	import { widgetName } from '#lib/widgets/installed.svelte.ts';

	let {
		page,
		items,
		ontoggle,
		grips
	}: {
		page: Page;
		items: Shown[];
		/** Gets the placement id of a widget that the user taps. Without it, nothing takes a tap. */
		ontoggle?: (id: string) => void;
		/** Lets the user move the lines between the widgets of this draft that come in. */
		grips?: SwapDraft;
	} = $props();
</script>

<div class="grid min-h-0 flex-1 gap-3 p-3" style={gridStyle(page)}>
	{#each items as { id, widget, rect, comes, chosen, small } (id)}
		<div
			class={[
				'relative grid place-items-center overflow-hidden rounded-xl border-2',
				comes
					? 'border-amber-400 bg-[color-mix(in_oklab,var(--color-amber-400)_22%,var(--background))]'
					: chosen
						? 'border-dashed border-primary bg-background'
						: 'border-border bg-card'
			]}
			style={cellStyle(rect)}
		>
			<span class={['grid max-w-full justify-items-center gap-3 px-4', chosen && 'opacity-50']}>
				<WidgetGlyph
					{widget}
					class={['size-14', comes ? 'bg-amber-400' : 'bg-primary'].join(' ')}
				/>
				<span class="max-w-full truncate text-2xl font-medium">{widgetName(widget)}</span>
			</span>
			{#if chosen || small}
				<span class="absolute bottom-3 rounded-full bg-background px-4 py-1 text-lg">
					{small ? 'a bit small' : 'leaves'}
				</span>
			{/if}
			{#if !comes && ontoggle}
				<button
					type="button"
					class="absolute inset-0 outline-none focus-visible:ring-4 focus-visible:ring-ring"
					aria-label={widgetName(widget)}
					aria-pressed={chosen}
					onclick={() => ontoggle(id)}
				></button>
			{/if}
			{#if comes && grips?.next(id)}
				<SwapGrip draft={grips} {id} grid={page} large />
			{/if}
		</div>
	{/each}
</div>
