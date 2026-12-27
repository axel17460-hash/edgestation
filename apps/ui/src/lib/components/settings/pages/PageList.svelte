<script lang="ts">
	import Pencil from '@lucide/svelte/icons/pencil';
	import { goto } from '$app/navigation';
	import { turnPage } from '#lib/components/edge/turn-page.ts';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import ClosedPreview from './ClosedPreview.svelte';
	import GridPreview from './GridPreview.svelte';
	import PageTabs from './PageTabs.svelte';
	import PreviewItem from './PreviewItem.svelte';

	/** The tabs of the pages in the page set of the context, with a preview of the open page. */
	let { title, description }: { title: string; description: string } = $props();

	const set = getPageSet();
	const pages = $derived(set.pages.current);

	const addAndEdit = () => goto(`${set.href}/${set.addPage()}`);

	// The open tab is the page that the user selected last, or the first page.
	const shown = $derived(pages.find((p) => p.id === set.shown.id) ?? pages[0]);
	const index = $derived(pages.indexOf(shown));

	/** The space between two previews when they pass. */
	const TURN_GAP_PX = 24;

	/** The side of the open page: 1 if it is after the page that was open before, -1 if before. */
	let side = $state(1);

	/** Opens the tab of page `id`, and turns its screen to the page. */
	function open(id: string) {
		side = Math.sign(pages.findIndex((p) => p.id === id) - index) || 1;
		set.shown.id = id;
		set.show(id);
	}

	/** Deletes the page `id` and opens the tab that takes its place. */
	function remove(id: string) {
		const i = pages.findIndex((p) => p.id === id);
		set.removePage(id);
		// The next page takes its place. After the last page, the page before it takes its place.
		const left = set.pages.current;
		side = i < left.length ? 1 : -1;
		set.shown.id = left[Math.min(i, left.length - 1)]?.id;
	}

	/** Turns the preview to another page as its screen does (see its page settings). */
	const turn = (side: number) => ({
		side,
		direction: set.direction.current,
		transition: set.transition.current,
		gap: TURN_GAP_PX
	});
</script>

<PageHeader {title} {description} />

{#if shown}
	<Tabs.Root bind:value={() => shown.id, open}>
		<PageTabs {shown} onadd={addAndEdit} onremove={remove}>
			<Button
				size="icon-sm"
				variant="ghost"
				aria-label="Edit"
				title="Edit"
				href="{set.href}/{shown.id}"
			>
				<Pencil />
			</Button>
		</PageTabs>
		<Tabs.Content value={shown.id}>
			<!-- Pages pass each other in one cell, which clips them but not the focus ring of the
			     preview. The key is the page, so its widgets come and go with it. They only scale in
			     or out when they are added to or removed from the open page. -->
			<div class="grid overflow-clip [overflow-clip-margin:0.25rem]">
				{#key shown.id}
					<!-- The whole preview opens the editor too. Ambient shows closed above open, as
					     the pointer finds it. -->
					<a
						href="{set.href}/{shown.id}"
						aria-label="Edit {shown.name}"
						in:turnPage={turn(side)}
						out:turnPage={turn(-side)}
						class="col-start-1 row-start-1 grid gap-3 rounded-lg outline-none [&>[data-preview]]:transition-[border-color,box-shadow] hover:[&>[data-preview]]:border-ring focus-visible:[&>[data-preview]]:border-ring focus-visible:[&>[data-preview]]:ring-3 focus-visible:[&>[data-preview]]:ring-ring/50"
					>
						{#if set.closed}
							<ClosedPreview page={shown} label="Closed" />
						{/if}
						<GridPreview page={shown} label="Open">
							{#each shown.items as item (item.id)}
								<PreviewItem widget={item.widget} rect={item} />
							{/each}
						</GridPreview>
					</a>
				{/key}
			</div>
		</Tabs.Content>
	</Tabs.Root>
{/if}
