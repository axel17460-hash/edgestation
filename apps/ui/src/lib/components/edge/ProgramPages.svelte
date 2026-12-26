<!--
	Turns the Edge to the page of a program when the program opens, and back when it closes (see
	`Follower`). It also follows the programs that change a contextual area (see `Recent`).
	For a program that asks first, a small card offers the page. The card leaves the rest of the Edge
	free, so the user can ignore it.
-->
<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.ts';
	import { areaPrograms } from '#lib/layout/areas.ts';
	import type { Page } from '#lib/layout/types.ts';
	import { Follower, type Offer } from '#lib/programs/follower.ts';
	import { openPrograms } from '#lib/programs/open.svelte.ts';
	import { Recent } from '#lib/programs/recent.ts';
	import { listWindows, stillRunning, watchFrontProgram } from '#lib/tauri/open-programs.ts';
	import { overlay } from '#lib/widgets/webview/motion.ts';
	import { fade } from 'svelte/transition';

	let {
		pages,
		shown,
		onshow
	}: {
		pages: Page[];
		/** The id of the page that shows now. */
		shown: string;
		/** Turns to the page `id`. */
		onshow: (id: string) => void;
	} = $props();

	/** Large buttons, for a finger on the Edge. */
	const BUTTON = 'h-14 rounded-2xl px-6 text-xl';
	/** How often to check if the open programs that have a page still run. */
	const CHECK_MS = 3000;

	let offer = $state.raw<Offer>();
	const offered = $derived(offer && pages.find((page) => page.id === offer?.page));

	const follower = new Follower({
		pages: () => pages,
		shown: () => shown,
		show: (id) => onshow(id),
		offer: (next) => (offer = next)
	});

	const recent = new Recent((files) => (openPrograms.current = files));
	const inAreas = $derived(new Set(areaPrograms(pages)));

	const linked = $derived(inAreas.size > 0 || pages.some((page) => page.programs?.length));
	$effect(() => {
		if (!linked) return;
		let stop: (() => void) | undefined;
		let ended = false;
		// Programs can be open already, for example after a reload of the Edge.
		listWindows()
			.then((programs) => ended || follower.start(programs))
			.catch(console.error)
			.finally(() => {
				if (ended) return;
				stop = watchFrontProgram((program) => {
					if (inAreas.has(program.file)) recent.front(program);
					follower.front(program);
				});
			});
		// The system does not tell when a program closes, so ask while one with a page is open.
		const timer = setInterval(() => {
			const checked = [...follower.running, ...recent.running];
			if (!checked.length) return;
			stillRunning(checked)
				.then((alive) => {
					follower.keep(checked, alive);
					recent.keep(checked, alive);
				})
				.catch(console.error);
		}, CHECK_MS);
		return () => {
			ended = true;
			stop?.();
			clearInterval(timer);
		};
	});

	// A program can be open before the user adds it to an area, or before the Edge starts. The text
	// changes only when the programs change, not at each edit of a page.
	const files = $derived([...inAreas].sort().join('\n'));
	$effect(() => {
		if (!files) return;
		listWindows()
			.then((programs) => recent.add(programs.filter(({ file }) => inAreas.has(file))))
			.catch(console.error);
	});

	$effect(() => {
		void shown;
		follower.turned();
	});
</script>

{#if offer && offered}
	<!-- Web views draw above the page, so they leave a hole for the card (see `overlay`). -->
	<div
		{@attach overlay}
		role="alertdialog"
		aria-labelledby="program-page-title"
		class="fixed top-4 left-1/2 z-40 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-6 rounded-3xl border bg-card/90 p-4 pl-7 shadow-lg backdrop-blur-md"
		transition:fade={{ duration: 150 }}
	>
		<p id="program-page-title" class="min-w-0 truncate text-2xl">
			<strong class="font-semibold">{offer.program}</strong> is open
		</p>
		<div class="flex shrink-0 gap-3">
			<Button variant="outline" class={BUTTON} onclick={() => follower.answer(false)}>
				Not now
			</Button>
			<Button class={BUTTON} onclick={() => follower.answer(true)}>
				<span class="max-w-72 truncate">Show {offered.name}</span>
			</Button>
		</div>
	</div>
{/if}
