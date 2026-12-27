<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { gridStyle } from '#lib/layout/grid.ts';
	import { lockOf, setShown, toggleLock } from '#lib/layout/lock.svelte.ts';
	import { stackOf } from '#lib/layout/stacks.ts';
	import { Steady } from '#lib/layout/steady.ts';
	import { ownPuts, show, watchersOf } from '#lib/layout/swaps.ts';
	import type { Page, Swap } from '#lib/layout/types.ts';
	import { tellSwaps } from '#lib/programs/now.ts';
	import { openPrograms } from '#lib/programs/open.svelte.ts';
	import { createPause } from '#lib/widgets/api/timers.ts';
	import { isBusy } from '#lib/widgets/idle.svelte.ts';
	import { installed } from '#lib/widgets/installed.svelte.ts';
	import { musicPlays, watchMusic } from '#lib/widgets/music.svelte.ts';
	import { layoutChanged } from '#lib/widgets/webview/motion.ts';
	import { scrollOnSliders } from './scroll-on-sliders.ts';
	import WidgetStack from './WidgetStack.svelte';
	import WidgetSlot from './WidgetSlot.svelte';

	let {
		page,
		paused,
		swapping = false
	}: {
		page: Page;
		paused: boolean;
		/** Follows what goes on, for the swaps of the page (see `swaps.ts`). */
		swapping?: boolean;
	} = $props();

	// Create it once, with the page state at mount. A pause or a resume never mounts the widgets
	// again.
	// svelte-ignore state_referenced_locally
	const pause = createPause(paused);
	$effect(() => pause.set(paused));

	// The widgets mount the first time the page shows, then stay. Thus a page that nobody looks
	// at loads nothing.
	let started = $state(false);
	$effect(() => {
		if (!paused) started = true;
	});

	const swaps = $derived((swapping && page.swaps) || []);
	const manifests = $derived(new Map(installed.current.map((manifest) => [manifest.id, manifest])));
	const watchers = $derived(swapping && started ? watchersOf(page, manifests) : []);
	const isMusic = (widget: string) => manifests.get(widget)?.adapt?.live === 'media';
	const isVideo = (widget: string) => !!manifests.get(widget)?.permissions?.includes('video');

	const followsMusic = $derived(
		started && swaps.some(({ when }) => 'widget' in when && isMusic(when.widget))
	);
	$effect(() => (followsMusic ? watchMusic() : undefined));

	const hasNews = (widget: string) =>
		[...page.items, ...watchers].some((item) => item.widget === widget && isBusy(item.id));
	/** True while the video of the browser shows as a widget. Its sound is no music then. */
	const video = $derived(
		[...page.items, ...watchers].some((item) => isVideo(item.widget) && isBusy(item.id))
	);
	const goesOn = ({ when }: Swap) =>
		'program' in when
			? openPrograms.current.includes(when.program.file)
			: isMusic(when.widget)
				? musicPlays(video)
				: hasNews(when.widget);
	const wanted = $derived(new Set(swaps.filter(goesOn).map(({ id }) => id)));

	/** A call or a song can pause, so its swap stays for a while. */
	const PATIENCE_MS = 20_000;
	/** The browser closes its video for a moment when it goes to the next one. */
	const VIDEO_PATIENCE_MS = 2000;
	function patienceOf(id: string) {
		const when = swaps.find((swap) => swap.id === id)?.when;
		if (!when || 'program' in when) return 0;
		// What played was the sound of the video that came.
		if (isMusic(when.widget) && video && musicPlays(false)) return 0;
		return isVideo(when.widget) ? VIDEO_PATIENCE_MS : PATIENCE_MS;
	}

	/** The swaps that are on, the last one that started first. */
	let on = $state.raw<string[]>([]);
	let steady: Steady | undefined;
	$effect(() => {
		if (!swapping || !started) return;
		const mine = new Steady((ids) => {
			const came = [...ids].filter((id) => !on.includes(id));
			on = [...came, ...on.filter((id) => ids.has(id))];
		}, patienceOf);
		steady = mine;
		untrack(() => mine.update(wanted));
		const touch = (e: PointerEvent) => {
			if (e.type !== 'pointermove' || e.pointerType === 'touch' || e.buttons) mine.touched();
		};
		const names = ['pointerdown', 'pointermove', 'pointerup'] as const;
		const options = { capture: true, passive: true };
		for (const name of names) document.addEventListener(name, touch, options);
		return () => {
			mine.stop();
			steady = undefined;
			for (const name of names) document.removeEventListener(name, touch, options);
		};
	});
	const lock = $derived(swapping ? lockOf(page.id) : undefined);
	$effect(() => {
		void started;
		steady?.lock(lock);
	});
	$effect(() => {
		void started;
		steady?.update(wanted);
	});
	$effect(() => {
		if (swapping) setShown(page.id, new Set(on));
	});

	// A lock knows only the swaps that the page had, so one that comes or goes opens it. The user
	// sees a change of a swap at once, also right after the touch that saved it.
	const made = $derived(swaps.map((swap) => JSON.stringify(swap)).join());
	let before: string | undefined;
	$effect(() => {
		if (before !== undefined && before !== made) {
			if (untrack(() => lock)) toggleLock(page.id);
			else untrack(() => steady?.follow());
		}
		before = made;
	});

	const shown = $derived(
		show(
			page,
			on.flatMap((id) => swaps.find((swap) => swap.id === id) ?? [])
		)
	);
	// Settings shows which swaps are on.
	$effect(() => {
		if (swapping && started) {
			tellSwaps(
				page.id,
				shown.swaps.map(({ id }) => id)
			);
		}
	});
	/** The widgets of the page, the ones that came, and the ones that tell when to come. */
	const items = $derived.by(() => {
		const { places } = shown;
		const watched = new Set(watchers.map(({ id }) => id));
		const puts = swapping
			? ownPuts(page).filter(({ id }) => places.has(id) && !watched.has(id))
			: [];
		// The watchers always come before the others, because a move in the document reloads frames.
		return [...page.items, ...watchers, ...puts].map((item) => ({
			...item,
			...places.get(item.id)
		}));
	});
	// Those without a place stay mounted, to tell when they have something to show.
	const isHidden = (id: string) => !shown.places.has(id);

	// A widget that shows, hides or grows moves no page, so tell the native views. `on` changes in
	// an effect, so the cards get their new places only after this one. The views measure them then.
	$effect(() => {
		void items;
		void tick().then(layoutChanged);
	});
</script>

<section
	{@attach scrollOnSliders}
	class="grid size-full shrink-0 gap-3 p-3 [content-visibility:auto]"
	style={gridStyle(page)}
	aria-label={page.name}
>
	{#each items as item (item.id)}
		{#if stackOf(item).length > 1}
			<WidgetStack {item} {paused} {started} hidden={isHidden(item.id)} />
		{:else}
			<WidgetSlot {item} {pause} {started} hidden={isHidden(item.id)} />
		{/if}
	{/each}
</section>
