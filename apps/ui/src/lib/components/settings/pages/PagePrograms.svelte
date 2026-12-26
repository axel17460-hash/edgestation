<script lang="ts">
	import Trash from '@lucide/svelte/icons/trash';
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { linkOf, linkProgram, unlinkProgram } from '#lib/programs/links.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import ProgramSelect from './ProgramSelect.svelte';

	/** The programs that turn the Edge to `page` when they open. */
	let { page }: { page: Page } = $props();

	const { pages } = getPageSet();

	const MODES = [
		{ ask: false, label: 'Switch' },
		{ ask: true, label: 'Ask first' }
	] as const;

	function label({ file, name }: { file: string; name: string }) {
		const other = linkOf(pages.current, file)?.page;
		return other ? `${name} (now opens ${other.name})` : name;
	}
</script>

{#snippet note()}
	The Edge turns to this page when the program opens, and back when it closes. Ask first shows a
	card on the Edge to tap instead.
{/snippet}

<SettingsGroup title="Open with a program" {note}>
	{#each page.programs ?? [] as program (program.file)}
		<SettingsRow label={program.name} description={program.file}>
			<SegmentedControl
				name="When {program.name} opens"
				items={MODES}
				selected={(mode) => mode.ask === (program.ask ?? false)}
				onpick={({ ask }) =>
					(pages.current = linkProgram(pages.current, page.id, { ...program, ask }))}
			>
				{#snippet label(mode)}{mode.label}{/snippet}
			</SegmentedControl>
			<Button
				size="icon-sm"
				variant="ghost"
				aria-label="Remove {program.name}"
				title="Remove"
				onclick={() => (pages.current = unlinkProgram(pages.current, page.id, program.file))}
			>
				<Trash />
			</Button>
		</SettingsRow>
	{/each}
	<ProgramSelect
		taken={(page.programs ?? []).map((program) => program.file)}
		{label}
		onpick={(program) => (pages.current = linkProgram(pages.current, page.id, program))}
	/>
</SettingsGroup>
