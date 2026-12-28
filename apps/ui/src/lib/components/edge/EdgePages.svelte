<!--
	The pages of the Edge, with the bar at their side. The page follows what goes on (see `Follower`),
	and the user arranges it right here: a finger that stays on a widget lifts it.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { add, fill, finer, resize } from '#lib/layout/arrange.ts';
	import {
		claim,
		isLinked,
		linkedPrograms,
		linkedWidgets,
		linksName,
		momentName,
		momentText,
		present,
		programKey,
		widgetKey
	} from '#lib/layout/moments.ts';
	import { copyData, copyPlacements, newWidget } from '#lib/layout/new-placement.ts';
	import type { Page, PageProgram } from '#lib/layout/types.ts';
	import { newId, removeIn, updateIn } from '#lib/lists.ts';
	import { isQuiet, mayAsk } from '#lib/programs/ask.ts';
	import { Follower, type Running } from '#lib/programs/follower.ts';
	import {
		asked,
		askOnEdge,
		barHides,
		layoutsIntroduced,
		pageDirection,
		pages as saved,
		pageTransition,
		stayOn
	} from '#lib/state/settings.svelte.ts';
	import { edgeScreen } from '#lib/state/edge-screen.svelte.ts';
	import { listOpenPrograms, stillRunning } from '#lib/tauri/open-programs.ts';
	import { installed } from '#lib/widgets/installed.svelte.ts';
	import { layoutChanged, overlay } from '#lib/widgets/webview/motion.ts';
	import ArrangePage from './ArrangePage.svelte';
	import EdgeCard from './EdgeCard.svelte';
	import { holdsItself } from './hold.ts';
	import PageCarousel from './PageCarousel.svelte';
	import PageRail from './PageRail.svelte';
	import Watchers from './Watchers.svelte';

	let {
		quiet = false
	}: {
		/** Shows no question, for example while another card shows. */
		quiet?: boolean;
	} = $props();

	const pages = $derived(saved.current);
	const manifests = $derived(new Map(installed.current.map((manifest) => [manifest.id, manifest])));

	let carousel: ReturnType<typeof PageCarousel>;
	let index = $state(0);
	const shown = $derived<Page | undefined>(pages[index]);

	export const turn = (by: number) => carousel.turn(by);
	export const find = () => carousel.find();
	export function show(id: string) {
		if (!draft) carousel.show(id);
	}

	/* The page follows what goes on. */

	let on = $state.raw<string[]>([]);
	const follower = new Follower({
		pages: () => saved.current,
		shown: () => saved.current[index]?.id,
		show: (id) => carousel.show(id)
	});
	$effect(() => {
		void shown?.id;
		untrack(() => follower.turned());
	});
	$effect(() => {
		void pages;
		untrack(() => follower.changed());
	});

	const locked = $derived(stayOn.current !== null);
	$effect(() => {
		if (locked || draft) follower.hold();
		else follower.release();
	});
	// The Edge starts on the page that it stays on.
	$effect(() => {
		const id = untrack(() => stayOn.current);
		if (id) carousel.show(id);
	});
	// It stays on the page that the user went to last.
	$effect(() => {
		const id = shown?.id;
		if (id && started && untrack(() => locked)) stayOn.current = id;
	});
	let started = false;
	$effect(() => {
		const timer = setTimeout(() => (started = true), 1000);
		return () => clearTimeout(timer);
	});
	function lock() {
		if (locked) {
			stayOn.current = null;
			follower.release(true);
			say('Follows your PC');
		} else if (shown) {
			stayOn.current = shown.id;
			say('Stays on this page');
		}
	}

	/* A short note. */

	const NOTE_MS = 1800;
	let note = $state<string>();
	let noteTimer: ReturnType<typeof setTimeout> | undefined;
	function say(text: string) {
		note = text;
		clearTimeout(noteTimer);
		noteTimer = setTimeout(() => (note = undefined), NOTE_MS);
	}
	$effect(() => () => clearTimeout(noteTimer));

	/* The program in front, to make a page for. */

	/** A program that the user only passes by is no reason to ask. */
	const FRONT_MS = 20_000;
	const ASK_MS = 30_000;
	/** A program without a page. Those that are no reason for one do not count. */
	let front = $state.raw<PageProgram>();
	/** True after it was in front for `FRONT_MS`. */
	let lasts = $state(false);
	let file: string | undefined;
	let frontProcess: Running | undefined;
	function inFront(process: Running) {
		if (process.file === file) return;
		file = process.file;
		if (isQuiet(process.file)) return;
		listOpenPrograms()
			.then((programs) => {
				const program = programs.find((program) => program.file === process.file);
				if (process.file !== file || !program) return;
				front = { file: program.file, name: program.name };
				frontProcess = process;
			})
			.catch(console.error);
	}
	$effect(() => {
		lasts = false;
		if (!front) return;
		const timer = setTimeout(() => (lasts = true), FRONT_MS);
		return () => clearTimeout(timer);
	});
	// The system does not tell when it closes.
	const CHECK_MS = 3000;
	$effect(() => {
		if (!fresh) return;
		const timer = setInterval(() => {
			const process = frontProcess;
			if (!process) return;
			stillRunning([process])
				.then((alive) => {
					if (alive.length || process !== frontProcess) return;
					front = file = undefined;
				})
				.catch(console.error);
		}, CHECK_MS);
		return () => clearInterval(timer);
	});
	/** The pages without the widgets that have nothing to show now. */
	const showing = $derived(pages.map((page) => present(page, on, manifests)));
	const linked = $derived({ programs: linkedPrograms(pages), widgets: linkedWidgets(pages) });
	const fresh = $derived(front && !linked.programs.has(front.file) ? front : undefined);

	/** What goes on, as links for a page. */
	const openPrograms = $derived(
		on.flatMap(
			(key) =>
				pages
					.flatMap(({ programs }) => programs ?? [])
					.find((program) => programKey(program.file) === key) ?? []
		)
	);
	const moments = $derived(
		on.flatMap((key) => (key.startsWith('widget:') ? [key.slice('widget:'.length)] : []))
	);

	/* A question when something new starts. */

	interface Offer {
		/** What the Edge keeps about it in `asked`. */
		key: string;
		/** What it is, for the settings. */
		name: string;
		text: string;
		links: { programs: PageProgram[]; moments: string[] };
	}
	const offerFor = $derived.by((): Offer | undefined => {
		if (quiet || draft || locked || !askOnEdge.current || !layoutsIntroduced.current) return;
		if (fresh && lasts) {
			const text = `${fresh.name} has no page yet.`;
			return {
				...{ key: programKey(fresh.file), name: fresh.name, text },
				links: { programs: [fresh], moments: [] }
			};
		}
		const page = shown;
		// The page belongs to something of this kind already.
		const covered = page?.moments?.some((widget) => moments.includes(widget));
		const widget = moments.find(
			(id) => !linked.widgets.has(id) && manifests.get(id)?.adapt?.arrives
		);
		if (widget && !covered) {
			return {
				...{ key: widgetKey(widget), name: momentName(widget, manifests) },
				text: `${momentText(widget, manifests)}.`,
				links: { programs: [], moments: [widget] }
			};
		}
		// Two that have a page each, but none together.
		const program = openPrograms[0];
		const other = moments.find((id) => linked.widgets.has(id));
		if (!program || !other) return;
		const both = pages.some(
			({ programs, moments }) =>
				moments?.includes(other) && programs?.some(({ file }) => file === program.file)
		);
		if (both) return;
		const links = { programs: [program], moments: [other] };
		const name = linksName(links, manifests);
		return {
			...{ key: `${programKey(program.file)}+${widgetKey(other)}`, name, links },
			text: `${program.name} and ${momentName(other, manifests)} have no page together.`
		};
	});
	let offer = $state.raw<Offer>();
	/** What the card was about since the Edge started. */
	const seen = new Set<string>();
	$effect(() => {
		const next = offerFor;
		untrack(() => {
			if (offer && offer.key !== next?.key) offer = undefined;
			if (!next || offer || seen.has(next.key)) return;
			const before = asked.current[next.key];
			if (!mayAsk(before)) return;
			seen.add(next.key);
			asked.current = {
				...asked.current,
				[next.key]: { name: next.name, times: (before?.times ?? 0) + 1 }
			};
			offer = next;
		});
	});
	$effect(() => {
		if (!offer) return;
		const timer = setTimeout(() => (offer = undefined), ASK_MS);
		return () => clearTimeout(timer);
	});
	function never() {
		if (!offer) return;
		const { key } = offer;
		asked.current = { ...asked.current, [key]: { ...asked.current[key], never: true } };
		offer = undefined;
	}

	/* The user arranges a page. */

	interface Draft {
		page: Page;
		/** The new id of each widget that a new page copies. */
		copies?: Map<string, string>;
	}
	let draft = $state.raw<Draft>();
	let arrange = $state<ReturnType<typeof ArrangePage>>();

	function arrangeShown() {
		if (!shown || draft) return;
		closeBar();
		offer = undefined;
		draft = { page: finer(shown) };
	}
	/** Starts a new page as a copy of the one that shows, so that it is never empty. */
	function make(links: Pick<Page, 'programs' | 'moments'>) {
		if (!shown || draft) return;
		closeBar();
		offer = undefined;
		const copies = new Map<string, string>();
		const base = finer(shown);
		let items = copyPlacements(base.items, copies);
		// The page for a video is of no use without a place for it.
		for (const widget of links.moments ?? []) {
			if (!manifests.get(widget)?.adapt?.arrives || items.some((i) => i.widget === widget))
				continue;
			const item = newWidget(pages, base, widget, manifests);
			const large = [...items].sort((a, b) => b.w * b.h - a.w * a.h)[0];
			// It gets the width that it likes beside the largest widget.
			const w = large ? Math.min(item.w, large.w - 2) : 0;
			if (w >= 2) {
				const { x, y, h } = large;
				items = fill(resize(base, items, large.id, 'left', -w), item, { x, y, w, h });
			} else items = large ? (add(base, items, item) ?? items) : [item];
		}
		const { cols, rows } = base;
		const page = { id: newId(), name: '', cols, rows, items, ...links };
		draft = { page, copies };
	}
	/** Without a program in front, the page has no link, and shows when the user taps it. */
	const makeNew = () => make({ programs: fresh ? [fresh] : [], moments: [] });

	async function done(page: Page) {
		const copies = draft?.copies;
		if (!copies)
			saved.current = claim(
				updateIn(pages, page.id, () => page),
				page.id
			);
		else {
			// The widgets read it when they mount, so it must be there before the page is.
			await copyData(copies).catch(console.error);
			const name = linksName(page, manifests) || `Page ${pages.length + 1}`;
			saved.current = claim([...pages, { ...page, name }], page.id);
			await tick();
			carousel.show(page.id);
		}
		const text = isLinked(page) ? `Saved. It shows with ${linksName(page, manifests)}` : 'Saved';
		draft = undefined;
		say(text);
	}
	function erase() {
		const id = draft?.page.id;
		draft = undefined;
		const left = removeIn(pages, id ?? '');
		if (!left.length) return;
		const next = left.find((page) => !isLinked(page)) ?? left[0];
		saved.current = left;
		void tick().then(() => carousel.show(next.id));
		say('Page deleted');
	}

	/* The bar hides, and a swipe in from the border brings it back. */

	/** The bar goes this long after the last touch on it. */
	const BAR_MS = 5000;
	/** After the user picked a page, only long enough to see it. */
	const PICKED_MS = 700;
	const SWIPE_PX = 16;
	let barOpen = $state(false);
	let barTimer: ReturnType<typeof setTimeout> | undefined;
	function openBar(ms = BAR_MS) {
		barOpen = true;
		clearTimeout(barTimer);
		barTimer = setTimeout(closeBar, ms);
	}
	function closeBar() {
		clearTimeout(barTimer);
		barOpen = false;
	}
	$effect(() => () => clearTimeout(barTimer));
	let swipe: { id: number; x: number; y: number } | undefined;
	const swipeFrom = (event: PointerEvent) =>
		(swipe = { id: event.pointerId, x: event.clientX, y: event.clientY });
	/** How far the finger went into the page, or back out for less than 0. */
	function swiped(event: PointerEvent) {
		if (event.pointerId !== swipe?.id) return 0;
		return flat ? swipe.y - event.clientY : event.clientX - swipe.x;
	}

	/* A finger that stays on a widget. */

	const HOLD_MS = 550;
	const HOLD_PX = 12;
	let hold: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | undefined;
	function letGo() {
		clearTimeout(hold?.timer);
		hold = undefined;
	}
	$effect(() => letGo);

	function down(event: PointerEvent) {
		const more = !!hold;
		letGo();
		// Two fingers turn the page.
		if (more || draft || event.button !== 0 || holdsItself(event)) return;
		const at = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY };
		const ids = event
			.composedPath()
			.flatMap((el) => (el instanceof HTMLElement && el.dataset.placement) || []);
		const item = shown?.items.find(({ id }) => ids.includes(id));
		const timer = setTimeout(async () => {
			hold = undefined;
			// The release is no tap on the widget.
			const swallow = (click: Event) => {
				click.stopPropagation();
				click.preventDefault();
			};
			window.addEventListener('click', swallow, { capture: true });
			window.addEventListener(
				'pointerup',
				() => setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 50),
				{ capture: true, once: true }
			);
			arrangeShown();
			await tick();
			if (item) arrange?.grab(item.id, at);
		}, HOLD_MS);
		hold = { id: event.pointerId, x: event.clientX, y: event.clientY, timer };
	}
	function move(event: PointerEvent) {
		if (event.pointerId !== hold?.id) return;
		if (Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > HOLD_PX) letGo();
	}

	const flat = $derived(edgeScreen.aspect < 1);
	const hides = $derived(barHides.current);
	$effect(() => {
		void flat;
		void hides;
		layoutChanged();
	});

	const introduces = $derived(!layoutsIntroduced.current && !quiet && !draft);
	const LARGE = 'h-16 shrink-0 rounded-2xl px-7 text-xl';
</script>

<svelte:window
	onpointermovecapture={move}
	onpointerupcapture={letGo}
	onpointercancelcapture={letGo}
/>

<div class={['relative flex size-full', flat && 'flex-col-reverse']}>
	{#if hides && !draft && !barOpen}
		<!-- Most of it is the border of the page, so it takes no touch from a widget. A tap works too. -->
		<button
			type="button"
			class={[
				'absolute z-20 grid touch-none place-items-center outline-none',
				flat ? 'inset-x-0 bottom-0 h-5' : 'inset-y-0 left-0 w-5'
			]}
			aria-label="Show the pages"
			onpointerdown={(event) => {
				event.currentTarget.setPointerCapture(event.pointerId);
				swipeFrom(event);
			}}
			onpointermove={(event) => swiped(event) > SWIPE_PX && openBar()}
			onclick={() => openBar()}
		>
			<span
				class={[
					'absolute rounded-full bg-foreground/25',
					flat ? 'bottom-1 h-1 w-20' : 'left-1 h-20 w-1'
				]}
			></span>
		</button>
	{/if}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		{@attach hides && barOpen ? overlay : undefined}
		class={[
			'flex shrink-0',
			!flat && 'h-full',
			!hides && draft && 'opacity-30',
			hides && [
				'absolute z-30 bg-background shadow-2xl shadow-black transition-[translate,visibility] duration-200 motion-reduce:transition-none',
				flat ? 'inset-x-0 bottom-0 border-t pt-3' : 'inset-y-0 left-0 border-r pr-3',
				!barOpen && ['invisible', flat ? 'translate-y-full' : '-translate-x-full']
			]
		]}
		inert={!!draft || (hides && !barOpen)}
		ontransitionend={(event) => event.target === event.currentTarget && layoutChanged()}
		onpointerdown={(event) => {
			swipeFrom(event);
			if (hides) openBar();
		}}
		onpointermove={(event) => hides && swiped(event) < -SWIPE_PX * 2 && closeBar()}
	>
		<PageRail
			{pages}
			shown={shown?.id}
			{on}
			fresh={fresh?.name}
			{locked}
			{flat}
			onselect={(id) => {
				carousel.show(id);
				openBar(PICKED_MS);
			}}
			onadd={makeNew}
			onarrange={arrangeShown}
			onlock={lock}
		/>
	</div>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="relative min-h-0 min-w-0 flex-1" onpointerdown={down} onpointerdowncapture={closeBar}>
		<PageCarousel
			bind:this={carousel}
			pages={showing}
			direction={pageDirection.current}
			transition={pageTransition.current}
			bar={false}
			covered={!!draft}
			onturn={(i) => {
				const turned = i !== index;
				index = i;
				if (turned && pages[i] && !draft) say(pages[i].name);
			}}
		/>
		{#if draft}
			<ArrangePage
				bind:this={arrange}
				page={draft.page}
				{pages}
				fresh={!!draft.copies}
				programs={fresh ? [fresh, ...openPrograms] : openPrograms}
				{moments}
				{manifests}
				ondone={done}
				oncancel={() => (draft = undefined)}
				ondelete={pages.length > 1 ? erase : undefined}
			/>
		{/if}
	</div>
</div>

<Watchers {pages} onchange={(keys) => ((on = keys), follower.update(keys))} onfront={inFront} />

{#if note}
	<div class="pointer-events-none fixed inset-0 z-50 grid place-items-center" role="status">
		<p
			{@attach overlay}
			class="max-w-[90%] truncate rounded-2xl border bg-card/90 px-6 py-2.5 text-3xl font-semibold shadow-lg"
		>
			{note}
		</p>
	</div>
{/if}

{#if introduces}
	<EdgeCard>
		{#snippet text()}
			<strong class="font-semibold">Hold a finger on a widget</strong> to move it or change its
			size. A page can now show by itself with a program. Swipe in from the {flat
				? 'bottom'
				: 'left'} border to see your pages.
		{/snippet}
		<Button variant="outline" class={LARGE} onclick={() => (layoutsIntroduced.current = true)}>
			Got it
		</Button>
		<Button
			class={LARGE}
			onclick={() => {
				layoutsIntroduced.current = true;
				arrangeShown();
			}}
		>
			Try it
		</Button>
	</EdgeCard>
{:else if offer}
	{@const { links } = offer}
	<EdgeCard>
		{#snippet text()}{offer?.text}{/snippet}
		<Button variant="ghost" class={LARGE} onclick={never}>Don't ask again</Button>
		<Button variant="outline" class={LARGE} onclick={() => (offer = undefined)}>Not now</Button>
		<Button class={LARGE} onclick={() => make(links)}>Make one from this</Button>
	</EdgeCard>
{/if}
