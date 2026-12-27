<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { guestsOf } from '#lib/layout/adapt.ts';
	import { isArea, shareSpace, shownIn } from '#lib/layout/areas.ts';
	import { gridStyle, XENEON_EDGE } from '#lib/layout/grid.ts';
	import { lockOf, setShown, toggleLock } from '#lib/layout/lock.svelte.ts';
	import { pictureCols, placesOf, viewOf, wanted } from '#lib/layout/plan.ts';
	import { Steady } from '#lib/layout/steady.ts';
	import type { Page, Placement } from '#lib/layout/types.ts';
	import { tellPage } from '#lib/programs/now.ts';
	import { openPrograms } from '#lib/programs/open.svelte.ts';
	import { createPause } from '#lib/widgets/api/timers.ts';
	import { isBusy, isIdle } from '#lib/widgets/idle.svelte.ts';
	import { installed } from '#lib/widgets/installed.svelte.ts';
	import { musicPlays, watchMusic } from '#lib/widgets/music.svelte.ts';
	import { layoutChanged } from '#lib/widgets/webview/motion.ts';
	import { scrollOnSliders } from './scroll-on-sliders.ts';
	import WidgetStack from './WidgetStack.svelte';
	import WidgetSlot from './WidgetSlot.svelte';

	let {
		page,
		paused,
		adapts = false,
		tellsNow = false
	}: {
		page: Page;
		paused: boolean;
		/** Shares the space by what the user does (see `adapt.ts`). */
		adapts?: boolean;
		/** Tells Settings what the page shows. */
		tellsNow?: boolean;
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

	let section = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	function colsFor(ratio: number) {
		const [w, h] = width && height ? [width, height] : [XENEON_EDGE.width, XENEON_EDGE.height];
		return pictureCols(page, ratio, w, h);
	}

	/** The widget that each area shows now, by the id of the area. */
	const inArea = $derived(
		new Map(
			page.items
				.filter(isArea)
				.map((area) => [area.id, shownIn(area, openPrograms.current, isIdle)] as const)
		)
	);
	const widgetOf = (item: Placement) => (isArea(item) ? inArea.get(item.id) : item);

	/** The manifests of the installed widgets. The page needs them only to adapt. */
	const manifests = $derived(new Map(installed.current.map((manifest) => [manifest.id, manifest])));
	const adaptOf = (item: Placement) => manifests.get(item.widget)?.adapt;
	/** The widgets that can come by themselves. */
	const guests = $derived(adapts && started ? guestsOf(page, installed.current) : []);
	const everyone = $derived([...page.items, ...guests]);

	const followsMedia = $derived(
		adapts &&
			started &&
			everyone.some((item) => {
				const shown = widgetOf(item);
				return shown && adaptOf(shown)?.live === 'media';
			})
	);
	$effect(() => (followsMedia ? watchMusic() : undefined));

	/** True while the video of the browser shows as a widget. Its sound is no news then. */
	const isVideo = (item: Placement) => !!manifests.get(item.widget)?.permissions?.includes('video');
	const video = $derived(
		everyone.some((item) => {
			const shown = widgetOf(item);
			return !!shown && isVideo(shown) && isBusy(shown.id);
		})
	);
	/** True if it has news, false if it has nothing to show. A widget that never tells has neither. */
	function news(item: Placement): boolean | undefined {
		if (adaptOf(item)?.live === 'media') return musicPlays(video);
		return isBusy(item.id) ? true : isIdle(item.id) ? false : undefined;
	}
	/** The ids of the widgets that show, as `steady` gets them. */
	const wantedNow = $derived(adapts ? wanted(page, guests, { widgetOf, news }) : new Set<string>());

	/** When each widget came in or was last touched, by id. The latest goes first. */
	const used = new Map<string, number>();
	/** A call or a song can pause, so its widget stays for a while. */
	const PATIENCE_MS = 20_000;
	/** A closed video is closed. An area with no widget to show would leave a hole. */
	const SHORT_PATIENCE_MS = 2000;
	let live = $state.raw<ReadonlySet<string>>(new Set());
	/** `used` at the last change. So a touch alone moves nothing. */
	let ranks: ReadonlyMap<string, number> = new Map();
	let steady: Steady | undefined;
	$effect(() => {
		if (!adapts || !started) return;
		const mine = new Steady(
			(ids) => {
				for (const id of ids) if (!live.has(id)) used.set(id, Date.now());
				ranks = new Map(used);
				live = ids;
			},
			(id) => {
				const item = everyone.find((item) => item.id === id);
				const shown = item && widgetOf(item);
				if (!shown) return SHORT_PATIENCE_MS;
				// What played was the sound of the video that came.
				if (adaptOf(shown)?.live === 'media' && video && musicPlays(false)) return 0;
				return isVideo(shown) ? SHORT_PATIENCE_MS : PATIENCE_MS;
			}
		);
		steady = mine;
		untrack(() => mine.update(wantedNow));
		const touch = (e: PointerEvent) => {
			if (e.type === 'pointermove' && e.pointerType !== 'touch' && !e.buttons) return;
			mine.touched();
			if (e.type !== 'pointerdown') return;
			const cell = [...(section?.children ?? [])].indexOf(
				e.composedPath().find((el) => (el as Element).parentElement === section) as Element
			);
			if (cell >= 0) used.set(items[cell].id, Date.now());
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
	const lock = $derived(adapts ? lockOf(page.id) : undefined);
	$effect(() => {
		void started;
		steady?.lock(lock);
	});
	$effect(() => {
		void started;
		steady?.update(wantedNow);
	});
	$effect(() => {
		if (adapts) setShown(page.id, live);
	});

	// A lock knows only the widgets that the page had, so a widget that comes or goes opens it.
	const placed = $derived(page.items.map(({ id }) => id).join());
	let before: string | undefined;
	$effect(() => {
		if (before !== undefined && before !== placed && untrack(() => lock)) toggleLock(page.id);
		before = placed;
	});

	const shared = $derived(
		shareSpace(page.items, new Set([...inArea].flatMap(([id, shown]) => (shown ? [] : [id]))))
	);
	/** The places of a page that adapts. With nothing to show, it is the page as the user made it. */
	const places = $derived(
		adapts ? placesOf(page, guests, manifests, { widgetOf, news, live, ranks }, colsFor) : undefined
	);
	// Settings shows what is on the Edge now.
	$effect(() => {
		if (tellsNow && started) {
			const now = { widgetOf, news, ranks };
			tellPage(page.id, viewOf(page, guests, places, now, openPrograms.current));
		}
	});
	const items = $derived(
		adapts ? everyone.map((item) => ({ ...item, ...places?.get(item.id) })) : shared
	);
	// Those without a place stay mounted, to tell when they have something to show.
	const isHidden = (id: string) =>
		adapts && (places ? !places.has(id) : guests.some((guest) => guest.id === id));

	// A widget that shows, hides or grows moves no page, so tell the native views. `live` changes in
	// an effect, so the cards get their new places only after this one. The views measure them then.
	$effect(() => {
		void items;
		void tick().then(layoutChanged);
	});
</script>

<section
	bind:this={section}
	bind:clientWidth={width}
	bind:clientHeight={height}
	{@attach scrollOnSliders}
	class="grid size-full shrink-0 gap-3 p-3 [content-visibility:auto]"
	style={gridStyle(page)}
	aria-label={page.name}
>
	{#each items as item (item.id)}
		{#if isArea(item) || item.above?.length || item.below?.length}
			<WidgetStack
				{item}
				home={isArea(item) ? inArea.get(item.id) : item}
				{paused}
				{started}
				hidden={isHidden(item.id)}
			/>
		{:else}
			<WidgetSlot {item} {pause} {started} hidden={isHidden(item.id)} />
		{/if}
	{/each}
</section>
