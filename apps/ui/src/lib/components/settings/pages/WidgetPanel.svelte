<script lang="ts">
	import Settings from '@lucide/svelte/icons/settings';
	import Trash from '@lucide/svelte/icons/trash';
	import X from '@lucide/svelte/icons/x';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { pageAdapts } from '#lib/layout/adapt.ts';
	import {
		addProgram,
		beside,
		isArea,
		isUsual,
		removeFromArea,
		setAreaWidget,
		setGivesSpace,
		withoutArea,
		type AreaTime
	} from '#lib/layout/areas.ts';
	import { removePlacement } from '#lib/layout/pages.ts';
	import type { Page, Placement, Space } from '#lib/layout/types.ts';
	import { newId } from '#lib/lists.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { installed } from '#lib/widgets/installed.svelte.ts';
	import { hasSettings } from '#lib/widgets/settings.ts';
	import AreaWidgetRow from './AreaWidgetRow.svelte';
	import ProgramSelect from './ProgramSelect.svelte';

	/** What the user can set for one place on a page of the Edge, right below the picture. */
	let {
		page,
		item,
		guest,
		name,
		why,
		center,
		onselect,
		onsettings,
		onclose
	}: {
		page: Page;
		item: Placement;
		/** True for a widget that comes by itself. It has no place in the layout of the user. */
		guest: boolean;
		name: string;
		why: string;
		/** Where its middle is on the picture, from 0 to 1. Not set if it does not show. */
		center?: number;
		/** The place has another id now, because another widget shows there with a program. */
		onselect: (id: string) => void;
		onsettings: (id: string) => void;
		onclose: () => void;
	} = $props();

	const { editPage } = getPageSet();
	const edit = (fn: (page: Page) => Page) => editPage(page.id, fn);

	const AUTO = 'auto';
	const OWN = [
		{
			value: AUTO,
			label: 'Automatic',
			text: 'In its place, and makes room when something needs it'
		},
		{
			value: 'first',
			label: 'Goes first',
			text: 'Grows when it has something to show, before the others'
		},
		{ value: 'keep', label: 'Always there', text: 'Never makes room for something else' },
		{ value: 'small', label: 'Stays small', text: 'Never larger than it needs' }
	];
	const GUEST = [
		{ value: AUTO, label: 'By itself', text: 'Comes when it has something to show' },
		{ value: 'first', label: 'Goes first', text: 'Comes, before the others' },
		{ value: 'small', label: 'Stays small', text: 'Comes, but never larger than it needs' },
		{ value: 'never', label: 'Never', text: 'Does not come to this page' }
	];
	const space = $derived(page.spaces?.[item.id] ?? AUTO);
	const setSpace = (value: string) =>
		edit((p) => {
			const { [item.id]: _, ...others } = p.spaces ?? {};
			return {
				...p,
				spaces: value === AUTO ? others : { ...others, [item.id]: value as Space }
			};
		});

	const adapts = $derived(pageAdapts(page));
	const area = $derived(isArea(item));
	const contexts = $derived(item.contexts ?? []);
	const programs = $derived(contexts.filter((context) => context.program));
	const usual = $derived(contexts.find(isUsual));
	const busy = $derived(contexts.find((context) => context.whenBusy));
	const configurable = $derived(
		!area &&
			!guest &&
			hasSettings(
				installed.current.find((w) => w.id === item.widget),
				item.settings
			)
	);

	/** The program that the user just added. The list of widgets for it opens at once. */
	let added = $state<string>();

	const set = (widget: string, time?: AreaTime) =>
		edit((p) => setAreaWidget(p, item.id, widget, time));
	function remove(context: string) {
		const left = contexts.filter(({ id }) => id !== context);
		edit((p) => withoutArea(removeFromArea(p, item.id, context), item.id));
		if (left.length === 1 && left[0].widget && isUsual(left[0])) onselect(left[0].id);
	}
</script>

<section class="relative mt-3.5 rounded-xl border bg-card" aria-label={name} data-widget-panel>
	{#if center !== undefined}
		<span
			class="absolute -top-[7px] size-3 -translate-x-1/2 rotate-45 border-t border-l bg-card"
			style="left:clamp(1.25rem, {center * 100}%, calc(100% - 1.25rem))"
			aria-hidden="true"
		></span>
	{/if}
	<div class="flex items-start justify-between gap-4 p-4 pb-3">
		<div class="grid min-w-0 gap-1">
			<h2 class="truncate text-base font-semibold">{name}</h2>
			<p class="text-sm text-muted-foreground">{why}</p>
		</div>
		<div class="flex shrink-0 gap-1">
			{#if configurable}
				<Button variant="outline" onclick={() => onsettings(item.id)}><Settings />Settings</Button>
			{/if}
			{#if !guest}
				<Button
					size="icon"
					variant="ghost"
					aria-label="Remove from the page"
					title="Remove from the page"
					onclick={() => {
						onclose();
						edit((p) => removePlacement(p, item.id));
					}}
				>
					<Trash />
				</Button>
			{/if}
			<Button size="icon" variant="ghost" aria-label="Close" title="Close" onclick={onclose}>
				<X />
			</Button>
		</div>
	</div>
	{#if adapts}
		<div class="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2 px-4 pb-4">
			{#each guest ? GUEST : OWN as { value, label, text } (value)}
				<button
					type="button"
					aria-pressed={space === value}
					class={[
						'grid content-start gap-0.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
						space === value ? 'border-primary bg-primary/15' : 'border-input hover:bg-muted/50'
					]}
					onclick={() => setSpace(value)}
				>
					<span class="font-medium">{label}</span>
					<span class="text-xs text-muted-foreground">{text}</span>
				</button>
			{/each}
		</div>
	{/if}
	{#if !guest}
		<div class="divide-y border-t">
			{#each programs as context (context.program!.file)}
				<AreaWidgetRow
					label="With {context.program!.name} open"
					{context}
					picking={context.program!.file === added && !context.widget}
					onpick={(widget) => set(widget, { program: context.program })}
					onremove={() => remove(context.id)}
					{onsettings}
				/>
			{/each}
			{#if area && (busy || !adapts)}
				<AreaWidgetRow
					label="Only when it has something to show"
					context={busy}
					idle
					onpick={(widget) => set(widget, { whenBusy: true })}
					onremove={() => busy && remove(busy.id)}
					{onsettings}
				/>
			{/if}
			{#if area}
				<AreaWidgetRow
					label="The rest of the time"
					context={usual}
					onpick={(widget) => set(widget)}
					onremove={() => usual && remove(usual.id)}
					{onsettings}
				/>
				{#if !adapts && !usual?.widget && !beside(item, 'below').length && !beside(item, 'above').length}
					<SettingsRow
						label="Give the space to the widget beside it"
						description="While there is nothing to show here, the widget on its left grows into it. If that one does not fit, the one on another side does."
					>
						<Switch
							aria-label="Give the space to the widget beside it"
							checked={item.givesSpace ?? false}
							onCheckedChange={(on) => edit((p) => setGivesSpace(p, item.id, on))}
						/>
					</SettingsRow>
				{/if}
			{/if}
			<ProgramSelect
				title="Show another widget here with a program"
				taken={programs.map((context) => context.program!.file)}
				onpick={(program) => {
					const areaId = newId();
					added = program.file;
					const moves = !area;
					edit((p) => addProgram(p, item.id, program, areaId));
					if (moves) onselect(areaId);
				}}
			/>
		</div>
	{/if}
</section>
