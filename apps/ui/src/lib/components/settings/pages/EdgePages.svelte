<!--
	The pages of the Edge, in one screen. The picture is the page while nothing special goes on, and
	the user arranges it there. A click on widgets makes them leave while something goes on, and
	the form below asks when, and what comes in. The list has all that the user set or taught.
-->
<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Undo from '@lucide/svelte/icons/undo-2';
	import { untrack } from 'svelte';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import PageTurningSettings from '#lib/components/settings/PageTurningSettings.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import { placementsOf } from '#lib/layout/pages.ts';
	import { describe, removeSwap } from '#lib/layout/swaps.ts';
	import type { Swap } from '#lib/layout/types.ts';
	import { edgeNow } from '#lib/state/edge-now.svelte.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { pageDirection, pageTransition } from '#lib/state/settings.svelte.ts';
	import { SwapDraft } from '#lib/state/swap-draft.svelte.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { hasSettings } from '#lib/widgets/settings.ts';
	import AddWidget from './AddWidget.svelte';
	import GridEditor from './GridEditor.svelte';
	import PageForm from './PageForm.svelte';
	import PagePrograms from './PagePrograms.svelte';
	import PageTabs from './PageTabs.svelte';
	import SwapForm from './SwapForm.svelte';
	import SwapList from './SwapList.svelte';
	import SwapPicture from './SwapPicture.svelte';
	import WidgetSettings, { commitSettings } from './WidgetSettings.svelte';

	let {
		id,
		widget
	}: {
		/** Opens this page. Without it, the page on the Edge opens. */
		id?: string;
		/** Opens the settings of this placement. */
		widget?: string;
	} = $props();

	const set = getPageSet();
	const pages = $derived(set.pages.current);

	$effect.pre(() => {
		if (id) set.shown.id = id;
	});
	const page = $derived(
		pages.find((p) => p.id === set.shown.id) ??
			pages.find((p) => p.id === edgeNow.current?.open) ??
			pages[0]
	);
	const manifests = $derived(new Map(installed.current.map((w) => [w.id, w])));

	/* The swap that the user makes. */

	let draft = $state.raw<SwapDraft>();
	const newDraft = (from?: Swap) =>
		new SwapDraft(
			{
				pages: () => pages,
				page: () => page,
				manifests: () => manifests,
				name: widgetName
			},
			from
		);
	/** The picture shows the page of the draft, not the one that the user arranges. */
	const preview = $derived(!!draft?.when);
	function toggle(item: string) {
		draft ??= newDraft();
		draft.toggle(item);
		if (!draft.takes.length && !draft.when) draft = undefined;
	}

	/** The swaps before the last change of them, for Undo. */
	let undo = $state.raw<{ page: string; swaps: Swap[] | undefined }>();
	const remember = () => (undo = { page: page.id, swaps: page.swaps });
	function save() {
		if (!draft) return;
		remember();
		set.pages.current = draft.saved();
		draft = undefined;
	}
	function remove(swap: string) {
		remember();
		if (draft?.id === swap) draft = undefined;
		set.editPage(page.id, (p) => removeSwap(p, swap));
	}
	function goBack() {
		if (!undo) return;
		const { swaps } = undo;
		set.editPage(undo.page, (p) => ({ ...p, swaps }));
		undo = undefined;
	}

	/* The settings of a widget. */

	// svelte-ignore state_referenced_locally
	let editingId = $state(widget);
	const editing = $derived.by(() => {
		const item = placementsOf(page).find((item) => item.id === editingId);
		return hasSettings(manifests.get(item?.widget ?? ''), item?.settings) ? item : undefined;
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
	// Another page starts afresh. An edit of the same page does not.
	const pageId = $derived(page.id);
	$effect(() => {
		void pageId;
		untrack(() => {
			draft = undefined;
			undo = undefined;
		});
	});
	// Settings turns the Edge to the page, so that both show the same one.
	$effect(() => {
		if (id) set.show(id);
	});
</script>

<PageHeader
	title="Edge pages"
	description="Arrange each page, and choose what changes on it when something starts."
/>

<Tabs.Root bind:value={() => page.id, open}>
	<PageTabs shown={page} onadd={() => open(set.addPage())} onremove={removePage} />
</Tabs.Root>

<div class="mt-5 flex min-h-9 flex-wrap items-center gap-3">
	{#if preview && draft?.when}
		<p class="flex-1 text-base font-semibold">
			{draft.swap ? 'Your page while' : 'Pick what comes in while'}
			{describe(draft.when, manifests)}
		</p>
	{:else}
		<PageForm {page} />
		<AddWidget {page} />
	{/if}
	{#if undo}
		<Button variant="outline" onclick={goBack}><Undo />Undo</Button>
	{/if}
</div>
{#if preview && draft}
	<!-- The same space as around the editor, so that the picture does not jump. -->
	<div class="py-7"><SwapPicture {page} {draft} /></div>
	<p class="text-xs text-muted-foreground">
		Yellow is what comes in. Drag the line between two of them to share the space. Click another
		widget to make it leave too.
	</p>
{:else}
	<GridEditor
		{page}
		selected={draft?.takes}
		onselect={toggle}
		onsettings={(next) => (editingId = next)}
		ondragstart={closeSettings}
	/>
	<p class="text-xs text-muted-foreground">
		{#if draft}
			Click more widgets if they should leave together.
		{:else}
			<strong class="font-semibold text-foreground">
				Click the widgets that should make way for others when something starts.
			</strong>
			Drag a widget to move it, pull a corner to resize it. A + adds a widget to swipe to, in the same
			place. A red widget does not fit yet: move or resize it onto free cells.
		{/if}
	</p>
{/if}

{#if draft}
	<SwapForm
		{page}
		{draft}
		onsave={save}
		onsettings={(next) => (editingId = next)}
		oncancel={() => (draft = undefined)}
	/>
{/if}

<SwapList {page} onchange={(swap) => (draft = newDraft(swap))} onremove={remove} />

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
