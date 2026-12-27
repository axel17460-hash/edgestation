<script lang="ts">
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import {
		beside,
		isUsual,
		removeFromArea,
		setAreaWidget,
		setGivesSpace,
		type AreaTime
	} from '#lib/layout/areas.ts';
	import type { Page, Placement } from '#lib/layout/types.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import AreaWidgetRow from './AreaWidgetRow.svelte';
	import ProgramSelect from './ProgramSelect.svelte';

	/** The widgets of contextual area `area` on `page`, one for each program or time. */
	let {
		page,
		area,
		title,
		onsettings
	}: { page: Page; area: Placement; title: string; onsettings: (id: string) => void } = $props();

	const { editPage } = getPageSet();

	const contexts = $derived(area.contexts ?? []);
	const programs = $derived(contexts.filter((context) => context.program));
	const other = $derived(contexts.find(isUsual));
	const busy = $derived(contexts.find((context) => context.whenBusy));

	const set = (widget: string, time?: AreaTime) =>
		editPage(page.id, (p) => setAreaWidget(p, area.id, widget, time));
	const remove = (id: string) => editPage(page.id, (p) => removeFromArea(p, area.id, id));
</script>

{#snippet note()}
	This part of the page changes with the program you use, and the rest stays. With several of these
	programs open, the one you used last decides. A widget that has something to show, such as a call,
	goes before them.
{/snippet}

<SettingsGroup {title} {note}>
	{#each programs as context (context.program!.file)}
		<AreaWidgetRow
			label="With {context.program!.name}"
			{context}
			onpick={(widget) => set(widget, { program: context.program })}
			onremove={() => remove(context.id)}
			{onsettings}
		/>
	{/each}
	<AreaWidgetRow
		label="Only when it has something to show"
		context={busy}
		idle
		onpick={(widget) => set(widget, { whenBusy: true })}
		onremove={() => busy && remove(busy.id)}
		{onsettings}
	/>
	<AreaWidgetRow
		label="The rest of the time"
		context={other}
		onpick={(widget) => set(widget)}
		onremove={() => other && remove(other.id)}
		{onsettings}
	/>
	{#if !other?.widget && !beside(area, 'below').length && !beside(area, 'above').length}
		<SettingsRow
			label="Give the space to the widget beside it"
			description="While the area has nothing to show, the widget on its left grows into it. If that one does not fit, the one on another side does."
		>
			<Switch
				aria-label="Give the space to the widget beside it"
				checked={area.givesSpace ?? false}
				onCheckedChange={(on) => editPage(page.id, (p) => setGivesSpace(p, area.id, on))}
			/>
		</SettingsRow>
	{/if}
	<ProgramSelect
		taken={programs.map((context) => context.program!.file)}
		onpick={(program) => set('', { program })}
	/>
</SettingsGroup>
