<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { adapt, guestsOf, traitsOf, type Unit } from '#lib/layout/adapt.ts';
	import { isArea, shareSpace, shownIn } from '#lib/layout/areas.ts';
	import { gridStyle, XENEON_EDGE } from '#lib/layout/grid.ts';
	import { lockOf, setShown, toggleLock } from '#lib/layout/lock.svelte.ts';
	import { Steady } from '#lib/layout/steady.ts';
	import type { AreaWidget, Page, Placement } from '#lib/layout/types.ts';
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
		adapts = false
	}: {
		page: Page;
		paused: boolean;
		/** Shares the space by what the user does (see `adapt.ts`). */
		adapts?: boolean;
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

	/** The space around and between the widgets, as `p-3` and `gap-3` below. */
	const GAP = 12;
	let section = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	/** The number of columns that a picture as high as the page fills. */
	function colsFor(ratio: number) {
		const [w, h] = width && height ? [width, height] : [XENEON_EDGE.width, XENEON_EDGE.height];
		const col = (w - GAP) / page.cols;
		return Math.min(page.cols, Math.max(1, Math.round(((h - 2 * GAP) * ratio + GAP) / col)));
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
	const wanted = $derived.by(() => {
		if (!adapts) return new Set<string>();
		const own = page.items.filter((item) => {
			const shown = widgetOf(item);
			return shown && (page.spaces?.[item.id] === 'keep' || news(shown) !== false);
		});
		return new Set([...own, ...guests.filter(news)].map(({ id }) => id));
	});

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
		untrack(() => mine.update(wanted));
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
		steady?.update(wanted);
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

	/** The areas with no widget to show. On a page that adapts, a new one waits for `live`. */
	const empty = $derived(
		new Set(
			[...inArea]
				.filter(([id, shown]) => !shown || (adapts && !live.has(id) && news(shown)))
				.map(([id]) => id)
		)
	);
	const shared = $derived(shareSpace(page.items, empty));
	/** The places of a page that adapts. */
	const places = $derived.by(() => {
		if (!adapts) return;
		const came = guests.filter(({ id }) => live.has(id));
		/** The widget of the user that a guest stands in for. */
		const replaced = (guest: Placement) =>
			page.items.find((item) => {
				const shown = widgetOf(item);
				return shown && adaptOf(guest)?.replaces?.includes(shown.widget);
			});
		const away = new Set(came.map((guest) => replaced(guest)?.id));
		const units = everyone
			.filter(({ id }) => live.has(id) && !away.has(id))
			.map((item): Unit => {
				const guest = came.includes(item);
				const shown = widgetOf(item) ?? item;
				const place = (guest && replaced(item)) || item;
				// The widget of the program in use is in use too.
				const inUse = shown !== item && !!(shown as AreaWidget).program;
				return {
					...traitsOf(manifests.get(shown.widget)),
					id: item.id,
					...{ x: place.x, y: place.y, w: place.w, h: place.h },
					// One that has no more news is still here for a while, and does not shrink first.
					live: news(shown) !== undefined,
					rank: inUse ? Infinity : (ranks.get(item.id) ?? 0),
					space: page.spaces?.[item.id],
					guest: guest ? (place === item ? 'alone' : { for: place.id }) : undefined
				};
			});
		return adapt(
			page,
			shared.filter(({ id }) => !empty.has(id)),
			units,
			colsFor
		);
	});
	const items = $derived(
		adapts ? everyone.map((item) => ({ ...item, ...places?.get(item.id) })) : shared
	);
	// Those without a place stay mounted, to tell when they have something to show.
	const isHidden = (id: string) => !!places && !places.has(id);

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
