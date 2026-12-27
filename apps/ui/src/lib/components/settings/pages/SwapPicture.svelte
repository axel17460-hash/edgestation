<script lang="ts">
	import SwapGrip from '#lib/components/SwapGrip.svelte';
	import type { Page } from '#lib/layout/types.ts';
	import type { SwapDraft } from '#lib/state/swap-draft.svelte.ts';
	import { widgetName } from '#lib/widgets/installed.svelte.ts';
	import GridPreview from './GridPreview.svelte';
	import PlaceLabel from './PlaceLabel.svelte';
	import PreviewItem from './PreviewItem.svelte';

	/** The page as it will be with `draft`. A click on a widget of the page makes it leave too. */
	let { page, draft }: { page: Page; draft: SwapDraft } = $props();
</script>

<GridPreview {page}>
	{#each draft.shown as { id, widget, rect, comes, chosen, small } (id)}
		<PreviewItem
			{widget}
			{rect}
			class={[
				'group',
				comes &&
					'border-amber-400! bg-[color-mix(in_oklab,var(--color-amber-400)_25%,var(--background))]!',
				chosen && 'ring-3 ring-primary'
			]}
		>
			{#snippet label()}
				<PlaceLabel
					{widget}
					name={widgetName(widget)}
					note={small ? 'a bit small' : undefined}
					small={rect.h === 1}
				/>
			{/snippet}
			{#if !comes}
				<button
					type="button"
					class="absolute inset-0 rounded-sm outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring"
					aria-label={widgetName(widget)}
					aria-pressed={chosen}
					onclick={() => draft.toggle(id)}
				></button>
			{:else if draft.next(id)}
				<SwapGrip {draft} {id} grid={page} />
			{/if}
		</PreviewItem>
	{/each}
</GridPreview>
