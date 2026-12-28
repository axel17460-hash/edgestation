<script lang="ts">
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';

	/** What a place on the picture of a page shows: the icon and the name of its widget. */
	let {
		widget,
		name,
		note,
		small = false
	}: {
		widget: string;
		name: string;
		note?: string;
		/** Leaves out the icon. */
		small?: boolean;
	} = $props();
</script>

<span class="pointer-events-none grid max-w-full justify-items-center gap-1.5 text-center">
	{#if !small}<WidgetGlyph {widget} />{/if}
	<span class="max-w-full truncate">{name}</span>
	{#if note}
		<span class="max-w-full truncate leading-tight text-muted-foreground">{note}</span>
	{/if}
</span>
