<!--
	The pages of the Edge, in one screen. "On the Edge" shows the open page as it is on the Edge now,
	or as it would be if other things went on. "My layout" is the page that the user arranges. A
	click on a widget in either picture opens what the user can set for it, right below.
-->
<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { invoke } from '@tauri-apps/api/core';
	import { untrack } from 'svelte';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import PageTurningSettings from '#lib/components/settings/PageTurningSettings.svelte';
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import { guestsOf, pageAdapts } from '#lib/layout/adapt.ts';
	import {
		changeOf,
		isGuest,
		placeLabel,
		programsOf,
		tellersOf,
		whenOf,
		whyOf
	} from '#lib/layout/explain.ts';
	import { placementsOf } from '#lib/layout/pages.ts';
	import { pictureCols, simulate, type WhatIf } from '#lib/layout/plan.ts';
	import type { Placement } from '#lib/layout/types.ts';
	import { linkOf } from '#lib/programs/links.ts';
	import { ProgramList } from '#lib/programs/list.svelte.ts';
	import { edgeNow } from '#lib/state/edge-now.svelte.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { pageDirection, pageTransition } from '#lib/state/settings.svelte.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { hasSettings } from '#lib/widgets/settings.ts';
	import type { AppInfo } from '#lib/widgets/types.ts';
	import AddWidget from './AddWidget.svelte';
	import EdgePicture from './EdgePicture.svelte';
	import GridEditor from './GridEditor.svelte';
	import PageForm from './PageForm.svelte';
	import PagePrograms from './PagePrograms.svelte';
	import PageTabs from './PageTabs.svelte';
	import WhatIfBar from './WhatIfBar.svelte';
	import WidgetPanel from './WidgetPanel.svelte';
	import WidgetSettings, { commitSettings } from './WidgetSettings.svelte';

	let {
		id,
		widget
	}: {
		/** Opens this page in "My layout". Without it, the page on the Edge opens. */
		id?: string;
		/** Opens the settings of this placement. */
		widget?: string;
	} = $props();

	const set = getPageSet();
	const pages = $derived(set.pages.current);

	$effect.pre(() => {
		if (id) set.shown.id = id;
	});
	const now = $derived(edgeNow.current);
	const page = $derived(
		pages.find((p) => p.id === set.shown.id) ?? pages.find((p) => p.id === now?.open) ?? pages[0]
	);
	const adapts = $derived(pageAdapts(page));

	const VIEWS = [
		{ view: 'edge', label: 'On the Edge' },
		{ view: 'mine', label: 'My layout' }
	] as const;
	// svelte-ignore state_referenced_locally
	let view = $state<'edge' | 'mine'>(id ? 'mine' : 'edge');

	const manifests = $derived(new Map(installed.current.map((w) => [w.id, w])));
	/** Also those that the user keeps away, so that they can come back. */
	const guests = $derived(
		adapts ? guestsOf({ ...page, spaces: undefined }, installed.current) : []
	);
	const away = (item: Placement) => page.spaces?.[item.id] === 'never';

	/* What goes on. */

	/** What the user asks about. Not set while the page shows what is on the Edge. */
	let what = $state.raw<WhatIf>();
	/** The programs that the user adds, by name. */
	let added = $state.raw<string[]>([]);
	const programs = $derived(programsOf(page));
	/** The ones of them that change nothing on this page. Another edit can give them a widget. */
	const others = $derived(added.filter((name) => ![...programs.values()].includes(name)));
	const live = $derived(now?.pages[page.id]);
	const { aspect } = $derived(set.screen);
	const colsFor = (ratio: number) => pictureCols(page, ratio, 720 * aspect, 720);
	const NOTHING: WhatIf = { programs: [], news: new Set() };
	/** Without an answer from the Edge, nothing goes on. */
	const asked = $derived.by((): WhatIf | undefined => {
		if (!what) return live ? undefined : NOTHING;
		const files = [...programs].filter(([, name]) => added.includes(name)).map(([file]) => file);
		return { ...what, programs: [...new Set([...what.programs, ...files])] };
	});
	const shown = $derived(
		asked ? simulate(page, manifests, { ...asked, ranks: live?.ranks }, colsFor) : live!
	);

	const list = new ProgramList(() => pages);
	let apps = $state.raw<string[]>([]);
	$effect(() => {
		void list.read();
		invoke<AppInfo[]>('apps_list')
			.then((found) => (apps = found.map(({ name }) => name)))
			.catch(console.error);
	});

	const tellers = $derived(tellersOf(page, manifests));
	const chips = $derived([
		...[...programs].map(([file, label]) => ({
			key: `program:${file}`,
			label,
			on: shown.programs.includes(file)
		})),
		...others.map((label) => ({ key: `other:${label}`, label, on: true })),
		...tellers.map((id) => ({
			key: `news:${id}`,
			label: whenOf(manifests, id, widgetName),
			on: asked ? asked.news.has(id) : shown.news.includes(id)
		}))
	]);
	/** All other programs that the user can ask about, open or not. */
	const askable = $derived.by(() => {
		const known = new Set([...programs.values(), ...others].map((name) => name.toLowerCase()));
		return [...list.without([]).map(({ name }) => name), ...apps]
			.filter((name) => !known.has(name.toLowerCase()) && known.add(name.toLowerCase()))
			.sort((a, b) => a.localeCompare(b));
	});
	const start = (): WhatIf => asked ?? { programs: shown.programs, news: new Set(shown.news) };

	function toggle(key: string) {
		const [kind, ...rest] = key.split(':');
		const value = rest.join(':');
		const from = start();
		if (kind === 'other') {
			added = added.filter((name) => name !== value);
		} else if (kind === 'program') {
			added = added.filter((name) => name !== programs.get(value));
			const without = from.programs.filter((file) => file !== value);
			const on = without.length < from.programs.length;
			// The last one that the user turns on is the one in use.
			what = { ...from, programs: on ? without : [value, ...without] };
		} else {
			const news = new Set(from.news);
			if (!news.delete(value)) news.add(value);
			what = { ...from, news };
		}
	}
	function addProgram(name: string) {
		what = start();
		added = [...added, name];
	}
	function reset() {
		what = undefined;
		added = [];
	}

	/** What a program does that changes no widget of this page. */
	const effects = $derived(
		others.map((name) => {
			const file = list.without([]).find((p) => p.name === name)?.file;
			const to = file && linkOf(pages, file)?.page;
			if (to && to !== page) return `${name} turns the Edge to ${to.name}.`;
			return `${name} changes nothing on this page yet. Click a widget to show another one there while it is open.`;
		})
	);

	const change = $derived(live && changeOf(page, live, manifests, widgetName));

	/* The widget that the user clicked. */

	let selectedId = $state<string>();
	const everyone = $derived([...page.items, ...guests]);
	const selected = $derived(everyone.find((item) => item.id === selectedId));
	const guest = $derived(!!selected && isGuest(page, selected));
	const place = $derived(
		selected && (view === 'edge' ? shown.places[selected.id] : guest ? undefined : selected)
	);
	const mineWhy = (item: Placement) =>
		away(item)
			? 'You set it to never come to this page.'
			: guest
				? 'Not in your layout. It comes by itself when it has something to show.'
				: page.spaces?.[item.id] === 'keep'
					? 'Always in this place, because you set it to Always there.'
					: 'Its place on the Edge, until something else needs the room.';
	const select = (next: string) => (selectedId = selectedId === next ? undefined : next);

	/** The widgets that are not in the picture. */
	const missing = $derived(
		view === 'mine'
			? guests
			: [...page.items, ...guests.filter(away)].filter((item) => !shown.places[item.id])
	);

	// svelte-ignore state_referenced_locally
	let editingId = $state(widget);
	const editing = $derived.by(() => {
		const item = placementsOf(page).find((item) => item.id === editingId);
		return hasSettings(
			installed.current.find((w) => w.id === item?.widget),
			item?.settings
		)
			? item
			: undefined;
	});
	const closeSettings = () => {
		commitSettings();
		editingId = undefined;
	};
	/** A click in "My layout". A widget to swipe to has no place of its own, only settings. */
	function pick(next: string) {
		if (page.items.some((item) => item.id === next)) select(next);
		else editingId = next;
	}

	function open(next: string) {
		if (next === page.id) return;
		set.shown.id = next;
		set.show(next);
	}
	function add() {
		open(set.addPage());
		view = 'mine';
	}
	function remove(gone: string) {
		const i = pages.findIndex((p) => p.id === gone);
		set.removePage(gone);
		const left = set.pages.current;
		set.shown.id = left[Math.min(i, left.length - 1)]?.id;
	}
	// Another page starts afresh. An edit of the same page does not.
	const pageId = $derived(page.id);
	$effect(() => {
		void pageId;
		untrack(() => {
			selectedId = undefined;
			reset();
		});
	});
	// Settings turns the Edge to the page, so that both show the same one.
	$effect(() => {
		if (id) set.show(id);
	});
</script>

<PageHeader
	title="Edge pages"
	description="Swipe with two fingers between pages on the Edge. Click a widget to see why it is there, or to change it."
/>

<Tabs.Root bind:value={() => page.id, open}>
	<PageTabs shown={page} onadd={add} onremove={remove} />
</Tabs.Root>

<div class="mt-5 mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
	<SegmentedControl
		name="What the picture shows"
		items={VIEWS}
		selected={(v) => v.view === view}
		onpick={(v) => {
			view = v.view;
			selectedId = undefined;
		}}
	>
		{#snippet label(v)}{v.label}{/snippet}
	</SegmentedControl>
	<label class="flex items-center gap-2.5 text-sm font-medium">
		This page follows what I do
		<Switch
			checked={adapts}
			onCheckedChange={(on) => set.editPage(page.id, (p) => ({ ...p, adapts: on }))}
		/>
	</label>
</div>

{#if view === 'edge'}
	<div class="grid gap-3">
		<WhatIfBar
			{chips}
			trying={!!what}
			programs={askable}
			ontoggle={toggle}
			onprogram={addProgram}
			onnothing={() => {
				what = NOTHING;
				added = [];
			}}
			onback={live ? reset : undefined}
		/>
		{#if !live && !what}
			<p class="text-sm text-muted-foreground">
				The Edge does not show this page yet. This is how it looks with nothing going on.
			</p>
		{/if}
		{#each effects as effect (effect)}
			<p class="text-sm text-muted-foreground">{effect}</p>
		{/each}
		<EdgePicture {page} items={everyone} view={shown} selected={selected?.id} onselect={select} />
	</div>
{:else}
	{#if change}
		<div
			class="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-primary/10 px-4 py-2.5 text-sm"
		>
			<p class="min-w-0 flex-1">{change}</p>
			<Button
				variant="outline"
				onclick={() => {
					view = 'edge';
					selectedId = undefined;
					reset();
				}}>See it</Button
			>
		</div>
	{/if}
	<div class="flex flex-wrap items-center gap-3">
		<PageForm {page} />
		<AddWidget {page} />
	</div>
	<GridEditor {page} selected={selected?.id} onselect={pick} ondragstart={closeSettings} />
	<p class="text-xs text-muted-foreground">
		Drag a widget to move it, pull a corner to resize it. A + adds a widget to swipe to, in the same
		place. A red widget does not fit yet: move or resize it onto free cells.
	</p>
{/if}

{#if selected}
	<WidgetPanel
		{page}
		item={selected}
		{guest}
		name={view === 'edge' && shown.widgets[selected.id]
			? widgetName(shown.widgets[selected.id])
			: placeLabel(selected, widgetName).name}
		why={view === 'edge'
			? whyOf(page, selected, shown, manifests, widgetName)
			: adapts
				? mineWhy(selected)
				: 'Always in this place.'}
		center={place && (place.x + place.w / 2) / page.cols}
		onselect={(next) => (selectedId = next)}
		onsettings={(next) => (editingId = next)}
		onclose={() => (selectedId = undefined)}
	/>
{/if}

{#if missing.length}
	<section class="mt-5 grid gap-2.5">
		<h2 class="text-sm font-medium">
			{view === 'mine'
				? 'Come by themselves'
				: what
					? 'Not on the page then'
					: 'Not on the Edge now'}
		</h2>
		<div class="flex flex-wrap gap-2">
			{#each missing as item (item.id)}
				<button
					type="button"
					aria-pressed={item.id === selected?.id}
					class={[
						'rounded-lg border bg-card px-3 py-2 text-left text-sm transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50',
						item.id === selected?.id && 'border-primary'
					]}
					onclick={() => select(item.id)}
				>
					<span class="font-medium">{placeLabel(item, widgetName).name}</span>
					<span class="text-muted-foreground">
						{view === 'mine'
							? away(item)
								? 'never'
								: `with ${whenOf(manifests, item.widget, widgetName)}`
							: whyOf(page, item, shown, manifests, widgetName)}
					</span>
				</button>
			{/each}
		</div>
	</section>
{/if}

<details class="group mt-8">
	<summary
		class="flex cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
	>
		<ChevronRight class="size-4 transition-transform group-open:rotate-90" />Open with a program,
		turning pages
	</summary>
	<div class="mt-5 grid gap-8">
		<PagePrograms {page} />
		<PageTurningSettings screen="the Edge" direction={pageDirection} transition={pageTransition} />
	</div>
</details>

<WidgetSettings {page} item={editing} onclose={closeSettings} />
