<script lang="ts">
	import Trash from '@lucide/svelte/icons/trash';
	import ChoiceSelect from '#lib/components/settings/controls/ChoiceSelect.svelte';
	import RefreshButton from '#lib/components/settings/controls/RefreshButton.svelte';
	import SegmentedControl from '#lib/components/settings/controls/SegmentedControl.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { linkOf, linkProgram, unlinkProgram } from '#lib/programs/links.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { listOpenPrograms, type OpenProgram } from '#lib/tauri/open-programs.ts';

	/** The programs that turn the Edge to `page` when they open. */
	let { page }: { page: Page } = $props();

	const { pages } = getPageSet();

	const MODES = [
		{ ask: false, label: 'Switch' },
		{ ask: true, label: 'Ask first' }
	] as const;

	let open = $state.raw<OpenProgram[]>([]);
	let reading = $state(false);
	let error = $state<string>();

	async function read() {
		reading = true;
		error = undefined;
		try {
			open = await listOpenPrograms();
		} catch (e) {
			error = `Couldn't list the open programs: ${e}`;
		} finally {
			reading = false;
		}
	}

	$effect(() => void read());

	// The user opens a program, then comes back to this window to pick it.
	const choices = $derived(
		open
			.filter(({ file }) => !page.programs?.some((program) => program.file === file))
			.map(({ file, name }) => {
				const other = linkOf(pages.current, file)?.page;
				return { value: file, label: other ? `${name} (now opens ${other.name})` : name };
			})
	);

	function add(file: string) {
		const program = open.find((program) => program.file === file);
		if (program) pages.current = linkProgram(pages.current, page.id, { ...program });
	}
</script>

<svelte:window onfocus={read} />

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
	<SettingsRow label="Add a program" description="Open it first, then pick it here." {error}>
		<ChoiceSelect
			{choices}
			value=""
			placeholder={choices.length ? 'Pick an open program…' : 'No other program is open'}
			onchange={add}
		/>
		<RefreshButton label="Read the open programs again" busy={reading} onclick={read} />
	</SettingsRow>
</SettingsGroup>
