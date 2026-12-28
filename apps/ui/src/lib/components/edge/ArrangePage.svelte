<!--
	Covers the page of the Edge while the user arranges it. Nothing is saved until Done. The bar below
	tells when the page shows, and has the widgets to add.
-->
<script lang="ts">
	import AppWindow from '@lucide/svelte/icons/app-window';
	import { untrack } from 'svelte';
	import Arranger from '#lib/components/arrange/Arranger.svelte';
	import WidgetTray from '#lib/components/arrange/WidgetTray.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import {
		isLinked,
		linksText,
		momentName,
		toggleMoment,
		toggleProgram,
		type Manifests
	} from '#lib/layout/moments.ts';
	import { newWidget } from '#lib/layout/new-placement.ts';
	import type { Page, PageProgram, Placement } from '#lib/layout/types.ts';

	let {
		page,
		pages,
		fresh,
		programs,
		moments,
		manifests,
		ondone,
		oncancel,
		ondelete,
		onsay
	}: {
		/** The page as it was, with small cells (see `finer`). */
		page: Page;
		pages: Page[];
		/** True for a page that is not saved yet. */
		fresh: boolean;
		/** What goes on now, to link the page to. */
		programs: PageProgram[];
		moments: string[];
		manifests: Manifests;
		ondone: (page: Page) => void;
		oncancel: () => void;
		/** Not set if the page can not go away. */
		ondelete?: () => void;
		/** Shows a short note. */
		onsay: (text: string) => void;
	} = $props();

	/** Without a touch for this long, what the user did is kept. */
	const IDLE_MS = 180_000;

	let draft = $state.raw(untrack(() => page));
	let steps = $state.raw<Placement[][]>([]);
	let arranger: ReturnType<typeof Arranger>;

	function change(items: Placement[]) {
		steps = [...steps, draft.items];
		draft = { ...draft, items };
	}
	function undo() {
		const items = steps.at(-1);
		if (!items) return;
		draft = { ...draft, items };
		steps = steps.slice(0, -1);
	}
	const make = (widget: string) => newWidget(pages, page, widget, manifests);

	/** Moves widget `id` with a finger that is on the page already. */
	export const grab: typeof arranger.grab = (id, at) => arranger.grab(id, at);

	/* When the page shows. */

	// A chip stays when its program closes, so that the user can put it back.
	const offered = $derived.by(() => {
		const all = [...(page.programs ?? []), ...programs];
		return all.filter(({ file }, i) => all.findIndex((other) => other.file === file) === i);
	});
	const things = $derived([...new Set([...(page.moments ?? []), ...moments])]);
	const text = $derived(linksText(draft, manifests));
	const usual = $derived(!isLinked(page) && !fresh);

	let idle: ReturnType<typeof setTimeout> | undefined;
	function wait() {
		clearTimeout(idle);
		idle = setTimeout(() => (steps.length ? ondone(draft) : oncancel()), IDLE_MS);
	}
	$effect(() => {
		wait();
		return () => clearTimeout(idle);
	});

	/** A tap by mistake must not take a page away. */
	const SURE_MS = 4000;
	let sure = $state(false);
	$effect(() => {
		if (!sure) return;
		const timer = setTimeout(() => (sure = false), SURE_MS);
		return () => clearTimeout(timer);
	});

	const BUTTON = 'h-20 shrink-0 rounded-2xl px-6 text-xl';
	const chip = (on: boolean) => [
		'flex h-14 max-w-64 shrink-0 items-center gap-2.5 rounded-full border-2 px-5 text-lg outline-none focus-visible:ring-4 focus-visible:ring-ring/50',
		on ? 'border-amber-400 bg-amber-400 text-black' : 'border-border bg-card'
	];
</script>

<div
	class="absolute inset-0 z-30 flex flex-col bg-background"
	role="group"
	aria-label="Arrange {page.name}"
	onpointerdowncapture={wait}
>
	<div class="min-h-0 flex-1">
		<Arranger
			bind:this={arranger}
			grid={page}
			items={draft.items}
			large
			onchange={change}
			onfull={() => onsay('No room. Take a widget away first.')}
		/>
	</div>
	<div class="flex shrink-0 flex-wrap items-center gap-4 px-3 pb-3">
		<div class="grid max-w-160 gap-2.5">
			<p class="truncate text-xl font-semibold">
				{#if text}Shows with {text}{:else if usual}Shows the rest of the time{:else}Shows when you
					tap it{/if}
			</p>
			{#if offered.length || things.length}
				<div
					class="flex max-w-full scrollbar-none gap-2 overflow-x-auto"
					role="group"
					aria-label="Show it with"
				>
					{#each offered as program (program.file)}
						{@const on = !!draft.programs?.some(({ file }) => file === program.file)}
						<button
							type="button"
							class={chip(on)}
							aria-pressed={on}
							onclick={() =>
								(draft = { ...draft, programs: toggleProgram(draft.programs, program) })}
						>
							<AppWindow class="size-6 shrink-0" /><span class="truncate">{program.name}</span>
						</button>
					{/each}
					{#each things as widget (widget)}
						{@const on = !!draft.moments?.includes(widget)}
						<button
							type="button"
							class={chip(on)}
							aria-pressed={on}
							onclick={() => (draft = { ...draft, moments: toggleMoment(draft.moments, widget) })}
						>
							<WidgetGlyph {widget} class="size-6 bg-current" />
							<span class="truncate">{momentName(widget, manifests)}</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>
		<WidgetTray
			items={draft.items}
			large
			onadd={(widget) => arranger.insert(make(widget))}
			onbring={(widget, event) => arranger.bring(make(widget), event)}
		/>
		<div class="flex shrink-0 gap-3">
			{#if fresh}
				<Button variant="ghost" class={BUTTON} onclick={oncancel}>Cancel</Button>
			{:else if ondelete}
				<Button
					variant={sure ? 'destructive' : 'ghost'}
					class={BUTTON}
					onclick={() => (sure ? ondelete() : (sure = true))}
				>
					{sure ? 'Delete it?' : 'Delete'}
				</Button>
			{/if}
			<Button variant="outline" class={BUTTON} disabled={!steps.length} onclick={undo}>Undo</Button>
			<Button class="{BUTTON} px-10" onclick={() => ondone(draft)}>Done</Button>
		</div>
	</div>
</div>
