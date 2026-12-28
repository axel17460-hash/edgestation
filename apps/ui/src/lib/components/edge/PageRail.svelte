<!--
	The bar at the side of the Edge with its pages. A tap goes to a page. A dot marks the pages whose
	program, video or call goes on now. Below are the buttons to arrange the page and to stay on it.
-->
<script lang="ts">
	import AppWindow from '@lucide/svelte/icons/app-window';
	import House from '@lucide/svelte/icons/house';
	import Lock from '@lucide/svelte/icons/lock';
	import LockOpen from '@lucide/svelte/icons/lock-open';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import { isLinked, programKey, widgetKey } from '#lib/layout/moments.ts';
	import type { Page } from '#lib/layout/types.ts';

	let {
		pages,
		shown,
		on,
		fresh,
		locked,
		flat = false,
		onselect,
		onadd,
		onarrange,
		onlock
	}: {
		pages: Page[];
		/** The id of the page that shows. */
		shown?: string;
		/** The keys of what goes on (see `moments.ts`). */
		on: readonly string[];
		/** The name of a program without a page that is in front. */
		fresh?: string;
		/** True if the Edge stays on this page. */
		locked: boolean;
		/** Lies along the bottom, for an Edge that stands upright. */
		flat?: boolean;
		onselect: (id: string) => void;
		/** Makes a new page from the one that shows. */
		onadd: () => void;
		onarrange: () => void;
		onlock: () => void;
	} = $props();

	let list = $state<HTMLElement>();
	// A page that shows by itself can be out of view in a long list.
	$effect(() => {
		const at = pages.findIndex(({ id }) => id === shown);
		list?.children[at]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
	});

	const goesOn = ({ programs = [], moments = [] }: Page) =>
		(!programs.length || programs.some(({ file }) => on.includes(programKey(file)))) &&
		moments.every((widget) => on.includes(widgetKey(widget)));

	const TAB =
		'relative grid w-24 shrink-0 content-center justify-items-center gap-1.5 rounded-2xl border-2 px-1 py-2 text-center text-base leading-tight outline-none focus-visible:ring-4 focus-visible:ring-ring/50';
	const TOOL =
		'grid h-16 w-24 shrink-0 place-items-center rounded-2xl outline-none active:bg-accent focus-visible:ring-4 focus-visible:ring-ring/50';
</script>

<nav
	class={['flex shrink-0 gap-2', flat ? 'px-3 pb-3' : 'h-full flex-col py-3 pl-3']}
	aria-label="Pages"
>
	<div
		bind:this={list}
		class={[
			'flex min-h-0 min-w-0 flex-1 scrollbar-none gap-2 overscroll-contain',
			flat ? 'touch-pan-x overflow-x-auto' : 'touch-pan-y flex-col overflow-y-auto'
		]}
	>
		{#each pages as page (page.id)}
			{@const { programs = [], moments = [] } = page}
			<button
				type="button"
				class={[
					TAB,
					'min-h-22',
					page.id === shown
						? 'border-primary bg-primary/15'
						: 'border-transparent text-muted-foreground active:bg-accent'
				]}
				aria-current={page.id === shown ? 'page' : undefined}
				onclick={() => onselect(page.id)}
			>
				{#if isLinked(page) && goesOn(page)}
					<span class="absolute top-2 right-2 size-2.5 rounded-full bg-amber-400"></span>
				{/if}
				<span class="flex items-center gap-1">
					{#if programs.length}<AppWindow class={moments.length ? 'size-7' : 'size-8'} />{/if}
					{#each moments.slice(0, 2) as widget (widget)}
						<WidgetGlyph
							{widget}
							class={['bg-current', programs.length ? 'size-7' : 'size-8'].join(' ')}
						/>
					{/each}
					{#if !isLinked(page)}<House class="size-8" />{/if}
				</span>
				<span class="line-clamp-2 max-w-full wrap-break-word">{page.name}</span>
			</button>
		{/each}
		<button
			type="button"
			class={[TAB, 'border-dashed border-border text-muted-foreground active:bg-accent']}
			aria-label={fresh ? `Make a page for ${fresh}` : 'Make a new page'}
			onclick={onadd}
		>
			<Plus class="size-7" />
			<span class="line-clamp-2 max-w-full wrap-break-word">{fresh ?? 'New'}</span>
		</button>
	</div>
	<button type="button" class={TOOL} aria-label="Arrange this page" onclick={onarrange}>
		<Pencil class="size-7" />
	</button>
	<button
		type="button"
		class={[TOOL, locked && 'bg-primary/15 text-primary']}
		aria-label="Stay on this page"
		aria-pressed={locked}
		onclick={onlock}
	>
		{#if locked}<Lock class="size-7" />{:else}<LockOpen class="size-7" />{/if}
	</button>
</nav>
