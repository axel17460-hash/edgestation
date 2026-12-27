<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash from '@lucide/svelte/icons/trash';
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import { quintOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { tabGlide } from '#lib/components/settings/tab-glide.svelte.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';

	/** The tabs of the pages, inside a `Tabs.Root`. */
	let {
		shown,
		onadd,
		onremove,
		children
	}: {
		/** The page whose tab is open. */
		shown: Page;
		onadd: () => void;
		onremove: (id: string) => void;
		/** More buttons for the open page. */
		children?: Snippet;
	} = $props();

	const set = getPageSet();
	const pages = $derived(set.pages.current);
	const index = $derived(pages.indexOf(shown));

	const glide = tabGlide(() => shown.id);
</script>

<!-- One row with the tabs in screen order, then the actions of the open page. The tabs wrap
     if they do not fit. -->
<div class="flex flex-wrap items-center gap-2">
	<Tabs.List class="max-w-full flex-wrap justify-start">
		{#each pages as page (page.id)}
			<div
				class="relative flex min-w-0"
				animate:flip={{ duration: prefersReducedMotion.current ? 0 : 350, easing: quintOut }}
			>
				<!-- The look of the open tab, in its own element so that it can glide between tabs. -->
				{#if page.id === shown.id}
					<span
						{@attach glide}
						class="pointer-events-none absolute top-0 left-0 size-full rounded-md border border-transparent bg-background shadow-sm dark:border-input dark:bg-input/30"
					></span>
				{/if}
				<Tabs.Trigger
					value={page.id}
					title={page.name}
					class="relative max-w-48 min-w-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent"
				>
					<span class="truncate">{page.name}</span>
				</Tabs.Trigger>
			</div>
		{/each}
	</Tabs.List>
	<Button size="icon-sm" variant="ghost" aria-label="Add page" title="Add page" onclick={onadd}>
		<Plus />
	</Button>
	<div class="ml-auto flex gap-1">
		<Button
			size="icon-sm"
			variant="ghost"
			aria-label="Move left"
			title="Move left"
			disabled={index === 0}
			onclick={() => set.movePage(shown.id, -1)}
		>
			<ChevronLeft />
		</Button>
		<Button
			size="icon-sm"
			variant="ghost"
			aria-label="Move right"
			title="Move right"
			disabled={index === pages.length - 1}
			onclick={() => set.movePage(shown.id, 1)}
		>
			<ChevronRight />
		</Button>
		{@render children?.()}
		<Button
			size="icon-sm"
			variant="ghost"
			aria-label="Delete"
			title="Delete"
			disabled={pages.length === 1}
			onclick={() => onremove(shown.id)}
		>
			<Trash />
		</Button>
	</div>
</div>
