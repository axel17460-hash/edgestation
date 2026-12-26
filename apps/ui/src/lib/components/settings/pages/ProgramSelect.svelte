<script lang="ts">
	import ChoiceSelect from '#lib/components/settings/controls/ChoiceSelect.svelte';
	import RefreshButton from '#lib/components/settings/controls/RefreshButton.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { listOpenPrograms, type OpenProgram } from '#lib/tauri/open-programs.ts';

	let {
		taken,
		label = ({ name }) => name,
		onpick
	}: {
		/** The files of the programs that the list leaves out, because they are picked already. */
		taken: string[];
		label?: (program: OpenProgram) => string;
		onpick: (program: OpenProgram) => void;
	} = $props();

	const { pages } = getPageSet();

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

	/** The programs that the pages use already. The user can pick them again while they are closed. */
	const used = $derived(
		pages.current.flatMap((page) => [
			...(page.programs ?? []),
			...page.items.flatMap((item) => item.contexts?.flatMap(({ program }) => program ?? []) ?? [])
		])
	);
	const programs = $derived.by(() => {
		const seen = new Set(taken);
		return [...open, ...used]
			.filter(({ file }) => !seen.has(file) && seen.add(file))
			.map(({ file, name }) => ({ file, name }));
	});
</script>

<!-- The user opens a program, then comes back to this window to pick it. -->
<svelte:window onfocus={read} />

<SettingsRow label="Add a program" description="Open it first, then pick it here." {error}>
	<ChoiceSelect
		choices={programs.map((program) => ({ value: program.file, label: label(program) }))}
		value=""
		placeholder={programs.length ? 'Pick a program…' : 'No other program is open'}
		onchange={(file) => {
			const program = programs.find((program) => program.file === file);
			if (program) onpick(program);
		}}
	/>
	<RefreshButton label="Read the open programs again" busy={reading} onclick={read} />
</SettingsRow>
