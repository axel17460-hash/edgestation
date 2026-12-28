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
		comesAndGoes,
		isLinked,
		linksText,
		momentClause,
		momentName,
		tells,
		toggleComing,
		toggleMoment,
		toggleProgram,
		type Manifests
	} from '#lib/layout/moments.ts';
	import { newWidget } from '#lib/layout/new-placement.ts';
	import type { Page, PageProgram, Placement } from '#lib/layout/types.ts';
	import { removeIn } from '#lib/lists.ts';
	import { widgetName } from '#lib/widgets/installed.svelte.ts';

	let {
		page,
		pages,
		fresh,
		programs,
		moments,
		manifests,
		ondone,
		oncancel,
		ondelete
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
	} = $props();

	/** Without a touch for this long, what the user did is kept, unless a widget has no place. */
	const IDLE_MS = 180_000;

	let draft = $state.raw(untrack(() => page));
	/** The widgets that have no place on the page now. The user puts them back or takes them away. */
	let aside = $state.raw<Placement[]>([]);
	let steps = $state.raw<{ items: Placement[]; aside: Placement[] }[]>([]);
	let arranger: ReturnType<typeof Arranger>;

	function change(items: Placement[], left: Placement[]) {
		steps = [...steps, { items: draft.items, aside }];
		draft = { ...draft, items };
		aside = left;
		asks = false;
	}
	function undo() {
		const before = steps.at(-1);
		if (!before) return;
		draft = { ...draft, items: before.items };
		aside = before.aside;
		asks = false;
		steps = steps.slice(0, -1);
	}
	/** Done was pressed, but some widgets have no place. */
	let asks = $state(false);
	const names = new Intl.ListFormat('en', { type: 'conjunction' });
	const lost = $derived(names.format(aside.map(({ widget }) => widgetName(widget))));
	function finish() {
		if (aside.length) asks = true;
		else ondone(draft);
	}

	let waiting = $state.raw<Placement>();
	let picked = $state(0);
	let single = $state.raw<Placement>();
	const comes = $derived(!!single && tells(manifests.get(single.widget)));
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
		idle = setTimeout(() => (steps.length && !aside.length ? ondone(draft) : oncancel()), IDLE_MS);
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
		'flex h-14 max-w-120 shrink-0 items-center gap-2.5 rounded-full border-2 px-5 text-lg outline-none focus-visible:ring-4 focus-visible:ring-ring/50',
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
			{aside}
			large
			onchange={change}
			bind:waiting
			bind:picked
			bind:single
		/>
	</div>
	<div class="flex shrink-0 flex-wrap items-center gap-4 px-3 pb-3">
		<div class="grid max-w-160 min-w-90 gap-2.5">
			<p class="truncate text-xl font-semibold">
				{#if waiting}Tap where {widgetName(waiting.widget)} goes{:else if picked}Now tap or drag
					what goes there{:else if text}Shows with {text}{:else if usual}Shows the rest of the time{:else}Shows
					when you tap it{/if}
			</p>
			{#if single && comes}
				<button
					type="button"
					class={chip(comesAndGoes(single, manifests))}
					aria-pressed={comesAndGoes(single, manifests)}
					onclick={() => single && change(toggleComing(draft.items, single.id, manifests), aside)}
				>
					<span class="truncate">Only while {momentClause(single.widget, manifests)}</span>
				</button>
			{:else if offered.length || things.length}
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
			{aside}
			{make}
			large
			{waiting}
			onpick={(item) => arranger.offer(item)}
			onbring={(item, event) => arranger.bring(item, event)}
			ondrop={(id) => change(draft.items, removeIn(aside, id))}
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
			<Button class="{BUTTON} px-10" onclick={finish}>Done</Button>
		</div>
	</div>
	{#if asks}
		<div class="absolute inset-0 z-40 grid place-items-center bg-black/60">
			<div
				class="grid max-w-3xl gap-6 rounded-3xl border bg-card p-8 text-center text-2xl"
				role="alertdialog"
				aria-label="Widgets without a place"
			>
				<p>
					<strong class="font-semibold">{lost}</strong>
					{aside.length > 1 ? 'have' : 'has'} no place on this page.
				</p>
				<div class="flex justify-center gap-4">
					<Button variant="outline" class={BUTTON} onclick={() => (asks = false)}>
						Keep arranging
					</Button>
					<Button class={BUTTON} onclick={() => ondone(draft)}>
						Remove {aside.length > 1 ? 'them' : 'it'} and save
					</Button>
				</div>
			</div>
		</div>
	{/if}
</div>
