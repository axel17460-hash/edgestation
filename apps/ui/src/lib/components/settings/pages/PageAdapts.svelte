<script lang="ts">
	import ChoiceSelect from '#lib/components/settings/controls/ChoiceSelect.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { guestId, pageAdapts } from '#lib/layout/adapt.ts';
	import { isArea } from '#lib/layout/areas.ts';
	import type { Page, Space } from '#lib/layout/types.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';

	/** Lets `page` share its space by what goes on, and what the user sets by hand for that. */
	let { page }: { page: Page } = $props();

	const { editPage } = getPageSet();
	const label = 'Follow what I do';
	const on = $derived(pageAdapts(page));

	const AUTO = 'auto';
	const OWN = [
		{ value: AUTO, label: 'Automatic' },
		{ value: 'first', label: 'Goes first' },
		{ value: 'keep', label: 'Always there, same size' },
		{ value: 'small', label: 'Stays small' }
	];
	const GUEST = [
		{ value: AUTO, label: 'Comes when it has something' },
		{ value: 'first', label: 'Comes and goes first' },
		{ value: 'small', label: 'Comes, but stays small' },
		{ value: 'never', label: 'Never comes' }
	];

	const placed = $derived(
		new Set(page.items.flatMap((item) => [item, ...(item.contexts ?? [])]).map((i) => i.widget))
	);
	const rows = $derived([
		...page.items.map((item) => ({
			id: item.id,
			name: isArea(item)
				? (item.contexts ?? [])
						.filter(({ widget }) => widget)
						.map(({ widget }) => widgetName(widget))
						.join(' / ') || widgetName(item.widget)
				: widgetName(item.widget),
			choices: OWN
		})),
		...installed.current
			.filter(({ id, adapt }) => adapt?.arrives && !placed.has(id))
			.map(({ id, name }) => ({ id: guestId(page, id), name, choices: GUEST }))
	]);

	const set = (id: string, value: string) =>
		editPage(page.id, (p) => {
			const { [id]: _, ...others } = p.spaces ?? {};
			return { ...p, spaces: value === AUTO ? others : { ...others, [id]: value as Space } };
		});
</script>

{#snippet note()}
	The layout above is the one at rest. Widgets with nothing to show leave, those with news get the
	space they like, and the others make room. Automatic works for all of them. The lock beside the
	page dots on the Edge keeps the layout as it is.
{/snippet}

<SettingsGroup title="Layout" {note}>
	<SettingsRow {label}>
		<Switch
			aria-label={label}
			checked={on}
			onCheckedChange={(adapts) => editPage(page.id, (p) => ({ ...p, adapts }))}
		/>
	</SettingsRow>
	{#if on}
		{#each rows as { id, name, choices } (id)}
			<SettingsRow label={name}>
				<ChoiceSelect
					{choices}
					value={page.spaces?.[id] ?? AUTO}
					onchange={(value) => set(id, value)}
				/>
			</SettingsRow>
		{/each}
	{/if}
</SettingsGroup>
