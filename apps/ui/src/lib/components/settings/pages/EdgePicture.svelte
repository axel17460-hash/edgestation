<script lang="ts">
	import { AREA } from '#lib/layout/areas.ts';
	import type { PageView } from '#lib/layout/plan.ts';
	import type { Page, Placement } from '#lib/layout/types.ts';
	import { widgetName } from '#lib/widgets/installed.svelte.ts';
	import GridPreview from './GridPreview.svelte';
	import PlaceLabel from './PlaceLabel.svelte';
	import PreviewItem from './PreviewItem.svelte';

	/** The page as the Edge shows it in `view`. A click on a widget selects it. */
	let {
		page,
		items,
		view,
		selected,
		onselect
	}: {
		page: Page;
		/** The widgets of the page, and those that can come by themselves. */
		items: Placement[];
		view: PageView;
		selected?: string;
		onselect: (id: string) => void;
	} = $props();

	/** A widget with news, or the one of a program, stands out. */
	const lit = (item: Placement) =>
		view.news.includes(view.widgets[item.id]) ||
		!!item.contexts?.some(
			({ widget, program }) =>
				program && widget === view.widgets[item.id] && view.programs.includes(program.file)
		);
</script>

<GridPreview {page}>
	{#each items.filter(({ id }) => view.places[id]) as item (item.id)}
		{@const widget = view.widgets[item.id] ?? AREA}
		<PreviewItem
			{widget}
			rect={view.places[item.id]}
			class={[
				'group',
				lit(item) &&
					'border-primary! bg-[color-mix(in_oklab,var(--primary)_32%,var(--background))]!',
				item.id === selected && 'ring-2 ring-foreground'
			]}
		>
			{#snippet label()}<PlaceLabel {widget} name={widgetName(widget)} />{/snippet}
			<button
				type="button"
				class="absolute inset-0 rounded-sm outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring"
				aria-label={widgetName(widget)}
				aria-pressed={item.id === selected}
				onclick={() => onselect(item.id)}
			></button>
		</PreviewItem>
	{/each}
</GridPreview>
