<!--
	The pages of the Edge, in one screen. The user arranges a page here as on the Edge itself, and
	picks what brings it.
-->
<script lang="ts" module>
	/**
	 * The widgets that lost their place, by page id. They are not saved, and stay while the settings
	 * window is open.
	 */
	const lost = $state<Record<string, Placement[]>>({});
</script>

<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Settings from '@lucide/svelte/icons/settings';
	import Undo from '@lucide/svelte/icons/undo-2';
	import { untrack } from 'svelte';
	import Arranger from '#lib/components/arrange/Arranger.svelte';
	import WidgetTray from '#lib/components/arrange/WidgetTray.svelte';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import PageTurningSettings from '#lib/components/settings/PageTurningSettings.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import { finer } from '#lib/layout/arrange.ts';
	import { comesAndGoes, momentClause, tells, toggleComing } from '#lib/layout/moments.ts';
	import { newWidget } from '#lib/layout/new-placement.ts';
	import { placementsOf } from '#lib/layout/pages.ts';
	import { addBeside, removeBeside, type Side } from '#lib/layout/stacks.ts';
	import type { Page, Placement } from '#lib/layout/types.ts';
	import { removeIn } from '#lib/lists.ts';
	import { mayAsk } from '#lib/programs/ask.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import {
		asked,
		askOnEdge,
		barHides,
		pageDirection,
		pageTransition
	} from '#lib/state/settings.svelte.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { hasSettings } from '#lib/widgets/settings.ts';
	import PageForm from './PageForm.svelte';
	import PageLinks from './PageLinks.svelte';
	import PageTabs from './PageTabs.svelte';
	import StackTabs from './StackTabs.svelte';
	import WidgetPicker from './WidgetPicker.svelte';
	import WidgetSettings, { commitSettings } from './WidgetSettings.svelte';

	let {
		id,
		widget
	}: {
		/** Opens this page. Without it, the page that was open last. */
		id?: string;
		/** Opens the settings of this placement. */
		widget?: string;
	} = $props();

	const set = getPageSet();
	const pages = $derived(set.pages.current);

	$effect.pre(() => {
		if (id) set.shown.id = id;
	});
	const page = $derived(pages.find((p) => p.id === set.shown.id) ?? pages[0]);
	/** The page with small cells, as the Edge arranges it. It is saved with the first change. */
	const fine = $derived(finer(page));
	const manifests = $derived(new Map(installed.current.map((w) => [w.id, w])));

	/* The widgets. */

	let arranger: ReturnType<typeof Arranger>;
	const aside = $derived(lost[page.id] ?? []);
	let steps = $state.raw<{ page: Page; aside: Placement[] }[]>([]);
	function edit(change: (page: Page) => Page) {
		steps = [...steps, { page, aside }];
		set.editPage(page.id, (p) => change(finer(p)));
	}
	function undo() {
		const before = steps.at(-1);
		if (!before) return;
		steps = steps.slice(0, -1);
		const { cols, rows, items, id } = before.page;
		lost[id] = before.aside;
		set.editPage(id, (p) => ({ ...p, cols, rows, items }));
	}
	const make = (widget: string) => newWidget(pages, fine, widget, manifests);
	let waiting = $state.raw<Placement>();
	let picked = $state(0);
	let single = $state.raw<Placement>();

	/** Where the widget picker adds a widget to swipe to: above or below placement `id`. */
	let adding = $state<{ id: string; side: Side }>({ id: '', side: 'below' });
	let picking = $state(false);

	/* The settings of a widget. */

	// svelte-ignore state_referenced_locally
	let editingId = $state(widget);
	const configurable = (item?: Placement) =>
		hasSettings(manifests.get(item?.widget ?? ''), item?.settings);
	const editing = $derived.by(() => {
		const item = placementsOf(page).find((item) => item.id === editingId);
		return configurable(item) ? item : undefined;
	});
	const closeSettings = () => {
		commitSettings();
		editingId = undefined;
	};

	/* The pages. */

	function open(next: string) {
		if (next === page.id) return;
		set.shown.id = next;
		set.show(next);
	}
	function removePage(gone: string) {
		const i = pages.findIndex((p) => p.id === gone);
		set.removePage(gone);
		const left = set.pages.current;
		set.shown.id = left[Math.min(i, left.length - 1)]?.id;
	}
	const pageId = $derived(page.id);
	$effect(() => {
		void pageId;
		untrack(() => {
			steps = [];
			waiting = undefined;
		});
	});
	// Settings turns the Edge to the page, so that both show the same one.
	$effect(() => {
		if (id) set.show(id);
	});

	/** What the Edge does not ask about any more. */
	const quiet = $derived(Object.values(asked.current).filter((entry) => !mayAsk(entry)));
	const names = new Intl.ListFormat('en', { type: 'conjunction' });
</script>

<PageHeader
	title="Edge pages"
	description="Arrange each page, and pick the program that brings it. You can do the same on the Edge: hold a finger on a widget."
/>

<Tabs.Root bind:value={() => page.id, open}>
	<PageTabs shown={page} onadd={() => open(set.addPage())} onremove={removePage} />
</Tabs.Root>

<div class="mt-5 flex min-h-9 flex-wrap items-center gap-3">
	<PageForm {page} grid={false} />
	<Button variant="outline" disabled={!steps.length} onclick={undo}><Undo />Undo</Button>
</div>

<!-- The widgets above and below the page stick out of it. -->
<div class="py-7">
	<div
		class="mx-auto rounded-lg border bg-background"
		style="aspect-ratio:{set.screen.aspect};width:min(100%, 60vh * {set.screen.aspect})"
	>
		<Arranger
			bind:this={arranger}
			grid={fine}
			items={fine.items}
			{aside}
			onchange={(items, left) => {
				closeSettings();
				edit((p) => ({ ...p, items }));
				lost[page.id] = left;
			}}
			bind:waiting
			bind:picked
			bind:single
		>
			{#snippet extra(item)}
				{#if configurable(item)}
					<button
						type="button"
						data-keep
						class="absolute top-0 left-0 z-20 grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground hover:text-foreground"
						aria-label="{widgetName(item.widget)} settings"
						title="Settings"
						onclick={() => (editingId = item.id)}
					>
						<Settings class="size-4" />
					</button>
				{/if}
				<StackTabs
					{item}
					rows={fine.rows}
					onadd={(side) => {
						adding = { id: item.id, side };
						picking = true;
					}}
					onremove={(id) => edit((p) => removeBeside(p, item.id, id))}
					onselect={(id) => (editingId = id)}
				/>
			{/snippet}
		</Arranger>
	</div>
</div>
<p class="mb-3 text-xs text-muted-foreground" role="status">
	{#if waiting}
		Click where {widgetName(waiting.widget)} goes. In the middle of a widget it takes its place, near
		a side it goes beside it.
	{:else if picked}
		Click or drag what goes there.
	{:else if aside.length}
		The widgets with a dashed border have no place on the page. Put them back, or press X. They go
		away when you close this window.
	{:else}
		Drag a widget to move it, and pull a white line to resize, or click it to pull any side. To add
		one, drag it from below, or click the places for it first. A + adds a widget to swipe to in the
		same place.
	{/if}
</p>
{#if single && tells(manifests.get(single.widget))}
	{@const { id, widget } = single}
	{@const comes = comesAndGoes(single, manifests)}
	<label class="mb-3 flex items-center gap-3 text-sm">
		<Switch
			bind:checked={
				() => comes, () => edit((p) => ({ ...p, items: toggleComing(p.items, id, manifests) }))
			}
		/>
		Show {widgetName(widget)} only while {momentClause(widget, manifests)}
	</label>
{/if}
{#key page.id}
	<WidgetTray
		items={fine.items}
		{aside}
		{make}
		{waiting}
		onpick={(item) => arranger.offer(item)}
		onbring={(item, event) => arranger.bring(item, event)}
		ondrop={(id) => {
			steps = [...steps, { page, aside }];
			lost[page.id] = removeIn(aside, id);
		}}
	/>
{/key}

<PageLinks {page} />

<label class="mt-8 flex items-center justify-between gap-4 rounded-xl border bg-card p-3.5 text-sm">
	<span class="grid gap-1">
		<span class="font-medium">Offer a page on the Edge when something new starts</span>
		<span class="text-muted-foreground">
			A program that you use for the first time, or a video that you pop out.
		</span>
	</span>
	<Switch bind:checked={() => askOnEdge.current, (next) => (askOnEdge.current = next)} />
</label>
<label class="mt-3 flex items-center justify-between gap-4 rounded-xl border bg-card p-3.5 text-sm">
	<span class="grid gap-1">
		<span class="font-medium">Hide the bar with the pages on the Edge</span>
		<span class="text-muted-foreground">Swipe in from the left border to bring it back.</span>
	</span>
	<Switch bind:checked={() => barHides.current, (next) => (barHides.current = next)} />
</label>
{#if quiet.length && askOnEdge.current}
	<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
		<p>It does not ask about {names.format(quiet.map(({ name }) => name))} any more.</p>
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

<details class="group mt-8">
	<summary
		class="flex cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
	>
		<ChevronRight class="size-4 transition-transform group-open:rotate-90" />Turning pages
	</summary>
	<div class="mt-5">
		<PageTurningSettings screen="the Edge" direction={pageDirection} transition={pageTransition} />
	</div>
</details>

<WidgetSettings {page} item={editing} onclose={closeSettings} />
<WidgetPicker
	bind:open={picking}
	title={adding.side === 'above' ? 'Add a widget above' : 'Add a widget below'}
	description={adding.side === 'above'
		? 'It takes the same place when you swipe down on it.'
		: 'It takes the same place when you swipe up on it.'}
	verb="Add"
	onpick={(widget) => {
		edit((p) => addBeside(p, adding.id, adding.side, widget.id));
		picking = false;
	}}
/>
