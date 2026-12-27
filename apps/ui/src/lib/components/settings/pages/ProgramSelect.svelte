<script lang="ts">
	import ChoiceSelect from '#lib/components/settings/controls/ChoiceSelect.svelte';
	import RefreshButton from '#lib/components/settings/controls/RefreshButton.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { ProgramList } from '#lib/programs/list.svelte.ts';
	import type { OpenProgram } from '#lib/tauri/open-programs.ts';

	let {
		title = 'Add a program',
		taken,
		label = ({ name }) => name,
		onpick
	}: {
		title?: string;
		/** The files of the programs that the list leaves out, because they are picked already. */
		taken: string[];
		label?: (program: OpenProgram) => string;
		onpick: (program: OpenProgram) => void;
	} = $props();

	const { pages } = getPageSet();
	const list = new ProgramList(() => pages.current);
	$effect(() => void list.read());

	const programs = $derived(list.without(taken));
</script>

<!-- The user opens a program, then comes back to this window to pick it. -->
<svelte:window onfocus={list.read} />

<SettingsRow label={title} description="Open it first, then pick it here." error={list.error}>
	<ChoiceSelect
		choices={programs.map((program) => ({ value: program.file, label: label(program) }))}
		value=""
		placeholder={programs.length ? 'Pick a program…' : 'No other program is open'}
		onchange={(file) => {
			const program = programs.find((program) => program.file === file);
			if (program) onpick(program);
		}}
	/>
	<RefreshButton label="Read the open programs again" busy={list.reading} onclick={list.read} />
</SettingsRow>
