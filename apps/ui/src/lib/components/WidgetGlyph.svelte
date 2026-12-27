<script lang="ts">
	import { installed } from '#lib/widgets/installed.svelte.ts';
	import { widgetUrl } from '#lib/widgets/url.ts';

	/** The icon of a widget in one color. Nothing for a widget without one. */
	let { widget, class: className = 'size-6 bg-primary' }: { widget: string; class?: string } =
		$props();

	const icon = $derived(installed.current.find((w) => w.id === widget)?.icon);
</script>

{#if icon}
	<span
		class={['shrink-0', className]}
		style:mask="url({widgetUrl(widget, icon)}) center / contain no-repeat"
		aria-hidden="true"
	></span>
{/if}
