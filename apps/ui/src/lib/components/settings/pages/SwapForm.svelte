<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import Settings from '@lucide/svelte/icons/settings';
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Select from '#lib/components/ui/select/index.ts';
	import { capital, describe, momentKey, sameMoment, tells } from '#lib/layout/swaps.ts';
	import type { Moment, Page } from '#lib/layout/types.ts';
	import { ProgramList } from '#lib/programs/list.svelte.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import type { SwapDraft } from '#lib/state/swap-draft.svelte.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { hasSettings } from '#lib/widgets/settings.ts';
	import WidgetPicker from './WidgetPicker.svelte';

	/** The three choices of a swap, below the picture: what leaves, when, and what comes in. */
	let {
		page,
		draft,
		onsave,
		onsettings,
		oncancel
	}: {
		page: Page;
		draft: SwapDraft;
		onsave: () => void;
		/** Opens the settings of a widget that is on the page already. */
		onsettings: (id: string) => void;
		oncancel: () => void;
	} = $props();

	const { pages } = getPageSet();
	const manifests = $derived(new Map(installed.current.map((w) => [w.id, w])));

	const leaves = $derived(page.items.filter(({ id }) => draft.takes.includes(id)));
	/** One click on a widget can also be for its settings. */
	const only = $derived(leaves.length === 1 && !draft.old ? leaves[0] : undefined);
	const configurable = (id: string, widget: string) =>
		hasSettings(
			manifests.get(widget),
			[...page.items, ...(page.swaps ?? []).flatMap(({ puts }) => puts)].find(
				(item) => item.id === id
			)?.settings
		);

	const list = new ProgramList(() => pages.current);
	$effect(() => void list.read());

	/** What the widgets can tell, then the programs that a page uses, and the one just picked. */
	const moments = $derived.by((): Moment[] => {
		const used = pages.current.flatMap(({ swaps }) => (swaps ?? []).map(({ when }) => when));
		const all: Moment[] = [
			...installed.current.filter(tells).map(({ id }) => ({ widget: id })),
			...used.filter((when) => 'program' in when),
			...(draft.when ? [draft.when] : [])
		];
		return [...new Map(all.map((when) => [momentKey(when), when])).values()];
	});
	const programs = $derived(
		list.without(moments.flatMap((when) => ('program' in when ? [when.program.file] : [])))
	);

	/** The likely widgets. The rest is in the list of all widgets. */
	const SHOWN = 6;
	const choices = $derived(draft.choices.filter(({ on }, i) => on || i < SHOWN));

	const clash = $derived.by(() => {
		const { swap } = draft;
		if (!swap?.when) return;
		const cells = draft.shown.filter(({ comes }) => comes).map(({ rect }) => rect);
		return (page.swaps ?? []).find(
			(other) =>
				other.id !== swap.id &&
				!sameMoment(other.when, swap.when) &&
				[...other.puts, ...page.items.filter(({ id }) => other.takes.includes(id))].some((a) =>
					cells.some(
						(b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
					)
				)
		);
	});

	let picking = $state(false);
	const CHIP =
		'inline-flex h-9 max-w-64 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
</script>

<!-- The user opens a program, then comes back to this window to pick it. -->
<svelte:window onfocus={list.read} />

{#snippet row(label: string, chips: Snippet)}
	<div class="grid gap-2 sm:grid-cols-[7.5rem_1fr]">
		<h3 class="text-sm leading-9 font-medium">{label}</h3>
		<div class="flex min-w-0 flex-wrap gap-2">{@render chips()}</div>
	</div>
{/snippet}

<section class="mt-3.5 grid gap-4 rounded-xl border bg-card p-4" aria-label="Make widgets leave">
	{#if only && configurable(only.id, only.widget)}
		<div class="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
			<p class="text-sm">
				<strong class="font-semibold">{widgetName(only.widget)}</strong>
				<span class="text-muted-foreground">can make way for others below.</span>
			</p>
			<Button variant="outline" onclick={() => onsettings(only.id)}><Settings />Settings</Button>
		</div>
	{/if}
	{#snippet left()}
		{#each leaves as { id, widget } (id)}
			<button
				type="button"
				class={[CHIP, 'border-input hover:bg-muted/50']}
				aria-label="Keep {widgetName(widget)} on the page"
				onclick={() => draft.toggle(id)}
			>
				<span class="truncate">{widgetName(widget)}</span><X class="size-3.5" />
			</button>
		{:else}
			<p class="text-sm leading-9 text-muted-foreground">Click a widget in the picture.</p>
		{/each}
	{/snippet}
	{@render row(leaves.length === 1 ? 'This leaves' : 'These leave', left)}
	{#snippet when()}
		{#each moments as moment (momentKey(moment))}
			{@const on = !!draft.when && sameMoment(draft.when, moment)}
			<button
				type="button"
				aria-pressed={on}
				class={[CHIP, on ? 'border-primary bg-primary/20' : 'border-input hover:bg-muted/50']}
				onclick={() => draft.setWhen(moment)}
			>
				<span class="truncate">{capital(describe(moment, manifests))}</span>
			</button>
		{/each}
		<Select.Root
			type="single"
			value=""
			onValueChange={(file) => {
				const program = programs.find((p) => p.file === file);
				if (program) draft.setWhen({ program });
			}}
		>
			<Select.Trigger class="h-9! rounded-full! border-dashed! px-3.5!">
				<Plus />Another program is open
			</Select.Trigger>
			<Select.Content class="max-h-80">
				{#each programs as { file, name } (file)}
					<Select.Item value={file} label={name} />
				{:else}
					<p class="px-3 py-2 text-sm text-muted-foreground">Open the program first.</p>
				{/each}
			</Select.Content>
		</Select.Root>
	{/snippet}
	{@render row('When', when)}
	{#if draft.when}
		{#snippet instead()}
			{#each choices as { key, widget, on } (key)}
				<span class="inline-flex">
					<button
						type="button"
						aria-pressed={on}
						class={[
							CHIP,
							on ? 'border-amber-400 bg-amber-400/15' : 'border-input hover:bg-muted/50'
						]}
						onclick={() => draft.pick(key)}
					>
						<WidgetGlyph {widget} class="size-4 {on ? 'bg-amber-400' : 'bg-primary'}" />
						<span class="truncate">{widgetName(widget)}</span>
					</button>
				</span>
			{/each}
			<Button
				variant="outline"
				class="rounded-full border-dashed px-3.5"
				onclick={() => (picking = true)}
			>
				<Plus />Another widget
			</Button>
		{/snippet}
		{@render row('Show instead', instead)}
	{/if}
	{#if draft.full}
		<p class="text-sm text-muted-foreground">
			There is no room for more. Click another widget in the picture to give them its place too.
		</p>
	{/if}
	{#if clash}
		<p class="text-sm text-muted-foreground">
			This uses the same place as what you set for when {describe(clash.when, manifests)}. If both
			happen, the last one that started gets it.
		</p>
	{/if}
	<div class="flex flex-wrap gap-2">
		<Button disabled={!draft.swap} onclick={onsave}>Save</Button>
		<Button variant="outline" onclick={oncancel}>Cancel</Button>
		{#if draft.old}
			{#each draft.puts.filter(({ id, widget }) => configurable(id, widget)) as { id, widget } (id)}
				<Button variant="ghost" onclick={() => onsettings(id)}>
					<Settings />{widgetName(widget)}
				</Button>
			{/each}
		{/if}
	</div>
</section>

<WidgetPicker
	bind:open={picking}
	title="Show instead"
	description="Pick a widget that comes in then."
	verb="Show"
	onpick={({ id }) => {
		if (!draft.choices.some(({ widget, on }) => widget === id && on)) draft.pick(id);
		picking = false;
	}}
/>
