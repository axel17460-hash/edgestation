<!-- When the Edge shows `page` by itself: with a program, a video, a call, or several at once. -->
<script lang="ts">
	import AppWindow from '@lucide/svelte/icons/app-window';
	import X from '@lucide/svelte/icons/x';
	import ChoiceSelect from '#lib/components/settings/controls/ChoiceSelect.svelte';
	import RefreshButton from '#lib/components/settings/controls/RefreshButton.svelte';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import {
		claim,
		isLinked,
		linksText,
		momentText,
		tells,
		toggleMoment,
		toggleProgram
	} from '#lib/layout/moments.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { updateIn } from '#lib/lists.ts';
	import { ProgramList } from '#lib/programs/list.svelte.ts';
	import { getPageSet } from '#lib/state/page-sets.svelte.ts';
	import { installed } from '#lib/widgets/installed.svelte.ts';

	let { page }: { page: Page } = $props();

	const { pages } = getPageSet();
	const manifests = $derived(new Map(installed.current.map((w) => [w.id, w])));
	const things = $derived(
		installed.current.filter((widget) => tells(widget) || page.moments?.includes(widget.id))
	);

	const list = new ProgramList(() => pages.current);
	$effect(() => void list.read());
	const programs = $derived(list.without((page.programs ?? []).map(({ file }) => file)));

	const set = (links: Pick<Page, 'programs' | 'moments'>) =>
		(pages.current = claim(
			updateIn(pages.current, page.id, (p) => ({ ...p, ...links })),
			page.id
		));

	const CHIP =
		'flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
	const ON = 'border-amber-400 bg-amber-400 text-black';
</script>

<!-- The user opens a program, then comes back to this window to pick it. -->
<svelte:window onfocus={list.read} />

<section class="mt-6 grid gap-3">
	<h2 class="text-sm font-medium">
		{#if isLinked(page)}
			Shows by itself with {linksText(page, manifests)}
		{:else}
			Shows the rest of the time, or when you tap it on the Edge
		{/if}
	</h2>
	<div class="flex flex-wrap items-center gap-2" role="group" aria-label="Show it with">
		{#each page.programs ?? [] as program (program.file)}
			<button
				type="button"
				class={[CHIP, ON]}
				title={program.file}
				aria-label="Remove {program.name}"
				onclick={() => set({ programs: toggleProgram(page.programs, program) })}
			>
				<AppWindow class="size-4" />{program.name}<X class="size-3.5" />
			</button>
		{/each}
		<ChoiceSelect
			choices={programs.map(({ file, name }) => ({ value: file, label: name }))}
			value=""
			placeholder={programs.length ? 'Add an open program…' : 'No other program is open'}
			onchange={(file) => {
				const program = programs.find((program) => program.file === file);
				if (program) set({ programs: toggleProgram(page.programs, program) });
			}}
		/>
		<RefreshButton label="Read the open programs again" busy={list.reading} onclick={list.read} />
		{#each things as { id } (id)}
			{@const on = !!page.moments?.includes(id)}
			<button
				type="button"
				class={[CHIP, on ? ON : 'bg-card hover:border-primary']}
				aria-pressed={on}
				onclick={() => set({ moments: toggleMoment(page.moments, id) })}
			>
				<WidgetGlyph widget={id} class="size-4 bg-current" />{momentText(id, manifests)}
			</button>
		{/each}
	</div>
	{#if list.error}<p class="text-sm text-destructive">{list.error}</p>{/if}
</section>
