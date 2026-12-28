<script lang="ts">
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { cellStyle, gridStyle } from '#lib/layout/grid.ts';
	import { describe, leaving, show } from '#lib/layout/swaps.ts';
	import type { Page, Swap } from '#lib/layout/types.ts';
	import { mayAsk } from '#lib/programs/ask.ts';
	import { edgeNow } from '#lib/state/edge-now.svelte.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { asked, askOnEdge } from '#lib/state/settings.svelte.ts';
	import { startTutorialOnEdge } from '#lib/tauri/events.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';

	/** What the user taught the Edge for `page`, one sentence each. */
	let {
		page,
		onchange,
		onremove
	}: {
		page: Page;
		onchange: (swap: Swap) => void;
		onremove: (id: string) => void;
	} = $props();

	const { screen } = getPageSet();
	const manifests = $derived(new Map(installed.current.map((w) => [w.id, w])));
	const on = $derived(edgeNow.current?.swaps[page.id] ?? []);

	const LIST = new Intl.ListFormat('en', { type: 'conjunction' });
	const names = (items: { widget: string }[]) =>
		LIST.format(items.map(({ widget }) => widgetName(widget)));
	function change(swap: Swap) {
		const away = leaving(page, swap);
		const come = `${names(swap.puts)} ${swap.puts.length > 1 ? 'come' : 'comes'} in`;
		return away.length ? `${come} for ${names(away)}` : come;
	}

	/** What the Edge does not ask about any more, although nothing shows for it. */
	const quiet = $derived(Object.values(asked.current).filter((entry) => !mayAsk(entry)));
</script>

<section class="mt-8 grid gap-3">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-sm font-medium">What changes on this page</h2>
		<Button variant="outline" onclick={() => startTutorialOnEdge().catch(console.error)}>
			<GraduationCap />Practice on the Edge
		</Button>
	</div>
	{#each page.swaps ?? [] as swap (swap.id)}
		{@const { places } = show(page, [swap])}
		<div class="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-3.5">
			<div
				class="grid w-36 shrink-0 gap-0.5 rounded-sm border bg-background p-0.5"
				style="{gridStyle(page)};aspect-ratio:{screen.aspect}"
				aria-hidden="true"
			>
				{#each places as [id, rect] (id)}
					<span
						class={[
							'rounded-[2px]',
							swap.puts.some((put) => put.id === id) ? 'bg-amber-400' : 'bg-primary/35'
						]}
						style={cellStyle(rect)}
					></span>
				{/each}
			</div>
			<p class="min-w-48 flex-1 text-sm">
				<strong class="font-semibold">While {describe(swap.when, manifests)},</strong>
				{change(swap)}.
				{#if on.includes(swap.id)}
					<span class="ml-1 whitespace-nowrap text-amber-400">On now</span>
				{/if}
			</p>
			<div class="flex gap-2">
				<Button variant="outline" onclick={() => onchange(swap)}>Change</Button>
				<Button variant="outline" onclick={() => onremove(swap.id)}>Remove</Button>
			</div>
		</div>
	{:else}
		<p class="text-sm text-muted-foreground">
			Nothing yet, so the page always stays as it is. The Edge asks when something new starts, or
			you can click widgets in the picture above.
		</p>
	{/each}
	<label class="flex items-center justify-between gap-4 rounded-xl border bg-card p-3.5 text-sm">
		<span class="grid gap-1">
			<span class="font-medium">Ask on the Edge when something new starts</span>
			<span class="text-muted-foreground">
				A program that you use for the first time, or a video that you pop out. It works for every
				page.
			</span>
		</span>
		<Switch bind:checked={() => askOnEdge.current, (next) => (askOnEdge.current = next)} />
	</label>
	{#if quiet.length && askOnEdge.current}
		<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
			<p>It does not ask about {LIST.format(quiet.map(({ name }) => name))} any more.</p>
			<Button
				variant="link"
				class="h-auto p-0"
				onclick={() =>
					(asked.current = Object.fromEntries(
						Object.entries(asked.current).filter(([, entry]) => mayAsk(entry))
					))}>Ask again</Button
			>
		</div>
	{/if}
</section>
