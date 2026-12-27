<script lang="ts">
	import { installed } from '#lib/widgets/installed.svelte.ts';
	import { widgetUrl } from '#lib/widgets/url.ts';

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

	const icon = $derived(installed.current.find((w) => w.id === widget)?.icon);
</script>

<span class="pointer-events-none grid max-w-full justify-items-center gap-1.5 text-center">
	{#if icon && !small}
		<span
			class="size-6 bg-primary"
			style:mask="url({widgetUrl(widget, icon)}) center / contain no-repeat"
			aria-hidden="true"
		></span>
	{/if}
	<span class="max-w-full truncate">{name}</span>
	{#if note}
		<span class="line-clamp-3 max-w-full leading-tight whitespace-normal text-muted-foreground">
			{note}
		</span>
	{/if}
</span>
