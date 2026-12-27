<script lang="ts">
	import Settings from '@lucide/svelte/icons/settings';
	import X from '@lucide/svelte/icons/x';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import type { AreaWidget } from '#lib/layout/types.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { hasSettings } from '#lib/widgets/settings.ts';
	import WidgetPicker from './WidgetPicker.svelte';

	/** One widget of a contextual area, and when it shows. */
	let {
		label,
		context,
		idle,
		picking = false,
		onpick,
		onremove,
		onsettings
	}: {
		label: string;
		/** Not set when the user picked nothing for this time. */
		context?: AreaWidget;
		/** Lists only the widgets that tell when they have something to show. */
		idle?: boolean;
		/** Opens the list of widgets at once, for a program that the user just added. */
		picking?: boolean;
		onpick: (widget: string) => void;
		onremove: () => void;
		onsettings: (id: string) => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let open = $state(picking);
	const configurable = $derived(
		hasSettings(
			installed.current.find((w) => w.id === context?.widget),
			context?.settings
		)
	);
</script>

<SettingsRow {label} description={context?.widget ? widgetName(context.widget) : 'No widget yet'}>
	{#if context && configurable}
		<Button variant="outline" onclick={() => onsettings(context.id)}><Settings />Settings</Button>
	{/if}
	<WidgetPicker
		bind:open
		variant="outline"
		{idle}
		title={label}
		description="Pick the widget that shows in this place then."
		verb="Show"
		onpick={(widget) => {
			onpick(widget.id);
			open = false;
		}}
	>
		{context?.widget ? 'Change' : 'Pick a widget'}
	</WidgetPicker>
	{#if context}
		<Button size="icon" variant="ghost" aria-label="Remove" title="Remove" onclick={onremove}>
			<X />
		</Button>
	{/if}
</SettingsRow>
