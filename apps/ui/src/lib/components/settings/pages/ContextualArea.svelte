<script lang="ts">
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import { removeFromArea, setAreaWidget } from '#lib/layout/areas.ts';
	import type { Page, PageProgram, Placement } from '#lib/layout/types.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import AreaWidgetRow from './AreaWidgetRow.svelte';
	import ProgramSelect from './ProgramSelect.svelte';

	/** The widgets of contextual area `area` on `page`, one for each program. */
	let {
		page,
		area,
		title,
		onsettings
	}: { page: Page; area: Placement; title: string; onsettings: (id: string) => void } = $props();

	const { editPage } = getPageSet();

	const contexts = $derived(area.contexts ?? []);
	const programs = $derived(contexts.filter((context) => context.program));
	const other = $derived(contexts.find((context) => !context.program));

	const set = (widget: string, program?: PageProgram) =>
		editPage(page.id, (p) => setAreaWidget(p, area.id, widget, program));
	const remove = (id: string) => editPage(page.id, (p) => removeFromArea(p, area.id, id));
</script>

{#snippet note()}
	This part of the page changes with the program you use, and the rest stays. With several of these
	programs open, the one you used last decides.
{/snippet}

<SettingsGroup {title} {note}>
	{#each programs as context (context.program!.file)}
		<AreaWidgetRow
			label="With {context.program!.name}"
			{context}
			onpick={(widget) => set(widget, context.program)}
			onremove={() => remove(context.id)}
			{onsettings}
		/>
	{/each}
	<AreaWidgetRow
		label="The rest of the time"
		context={other}
		onpick={(widget) => set(widget)}
		onremove={() => other && remove(other.id)}
		{onsettings}
	/>
	<ProgramSelect
		taken={programs.map((context) => context.program!.file)}
		onpick={(program) => set('', program)}
	/>
</SettingsGroup>
