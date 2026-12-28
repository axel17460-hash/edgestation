<!--
	Follows what goes on, for the pages that belong to it (see `moments.ts`): the programs that are
	open, and the widgets that have something to show. These widgets run here out of view, because
	the ones on the other pages are paused.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import {
		comingWidgets,
		isMusic,
		linkedPrograms,
		linkedWidgets,
		programKey,
		tells,
		widgetKey
	} from '#lib/layout/moments.ts';
	import { newWidget } from '#lib/layout/new-placement.ts';
	import { Steady } from '#lib/layout/steady.ts';
	import type { Page } from '#lib/layout/types.ts';
	import type { Running } from '#lib/programs/follower.ts';
	import { Recent } from '#lib/programs/recent.ts';
	import { listWindows, stillRunning, watchFrontProgram } from '#lib/tauri/open-programs.ts';
	import { createPause } from '#lib/widgets/api/timers.ts';
	import { isBusy } from '#lib/widgets/idle.svelte.ts';
	import { installed } from '#lib/widgets/installed.svelte.ts';
	import { musicPlays, watchMusic } from '#lib/widgets/music.svelte.ts';
	import WidgetHost from './WidgetHost.svelte';

	let {
		pages,
		onchange,
		onfront
	}: {
		pages: Page[];
		/** Gets the keys of what goes on, the last one that started first. */
		onchange: (on: string[]) => void;
		/** Gets the program in front, each time that it changes. */
		onfront: (program: Running) => void;
	} = $props();

	/** How often to check if the open programs that bring a page still run. */
	const CHECK_MS = 3000;
	/** A call or a song can pause, so its page stays for a while. */
	const PATIENCE_MS = 20_000;
	/** The browser closes its video for a moment when it goes to the next one. */
	const VIDEO_PATIENCE_MS = 2000;

	const manifests = $derived(new Map(installed.current.map((manifest) => [manifest.id, manifest])));
	const isVideo = (widget: string) => !!manifests.get(widget)?.permissions?.includes('video');

	/* The programs. */

	let open = $state.raw<string[]>([]);
	const recent = new Recent((files) => (open = files));
	const linked = $derived(linkedPrograms(pages));

	$effect(() =>
		watchFrontProgram((program) => {
			if (linked.has(program.file)) recent.front(program);
			onfront(program);
		})
	);
	// The system does not tell when a program closes, so ask while one that brings a page is open.
	$effect(() => {
		const timer = setInterval(() => {
			const checked = recent.running;
			if (!checked.length) return;
			stillRunning(checked)
				.then((alive) => recent.keep(checked, alive))
				.catch(console.error);
		}, CHECK_MS);
		return () => clearInterval(timer);
	});
	// A program can be open before the user picks it for a page, or before the Edge starts. The text
	// changes only when the programs change, not at each edit of a page.
	const files = $derived([...linked].sort().join('\n'));
	$effect(() => {
		if (!files) return;
		listWindows()
			.then((programs) => recent.add(programs.filter(({ file }) => linked.has(file))))
			.catch(console.error);
	});

	/* The widgets. */

	const asked = $derived(new Set([...linkedWidgets(pages), ...comingWidgets(pages, manifests)]));
	const watched = $derived(
		installed.current.filter(
			(widget) =>
				!widget.error &&
				(asked.has(widget.id) || widget.adapt?.arrives) &&
				tells(widget) &&
				!isMusic(widget)
		)
	);
	const watcherId = (widget: string) => `watcher-${widget}`;
	const pause = createPause(false);
	/** The settings that the user gave the widget on some page, such as the address of a program. */
	const watcher = (widget: string) => ({
		...newWidget(pages, { cols: 8, rows: 2 }, widget, manifests),
		id: watcherId(widget)
	});

	const music = $derived([...asked].filter((widget) => isMusic(manifests.get(widget))));
	const followsMusic = $derived(music.length > 0);
	$effect(() => (followsMusic ? watchMusic() : undefined));
	/** True while the video of the browser is open. Its sound is no music then. */
	const video = $derived(watched.some(({ id }) => isVideo(id) && isBusy(watcherId(id))));

	const wanted = $derived([
		...open.filter((file) => linked.has(file)).map(programKey),
		...watched.filter(({ id }) => isBusy(watcherId(id))).map(({ id }) => widgetKey(id)),
		...(followsMusic && musicPlays(video) ? music.map(widgetKey) : [])
	]);

	function patienceOf(key: string) {
		if (key.startsWith('program:')) return 0;
		const widget = key.slice('widget:'.length);
		// What played was the sound of the video that came.
		if (isMusic(manifests.get(widget)) && video && musicPlays(false)) return 0;
		return isVideo(widget) ? VIDEO_PATIENCE_MS : PATIENCE_MS;
	}

	let on: string[] = [];
	const steady = new Steady((keys) => {
		const came = [...keys].filter((key) => !on.includes(key));
		on = [...came, ...on.filter((key) => keys.has(key))];
		onchange(on);
	}, patienceOf);
	$effect(() => {
		const touch = (event: PointerEvent) => {
			if (event.type !== 'pointermove' || event.pointerType === 'touch' || event.buttons) {
				steady.touched();
			}
		};
		const names = ['pointerdown', 'pointermove', 'pointerup'] as const;
		const options = { capture: true, passive: true };
		for (const name of names) document.addEventListener(name, touch, options);
		return () => {
			steady.stop();
			for (const name of names) document.removeEventListener(name, touch, options);
		};
	});
	$effect(() => {
		const keys = new Set(wanted);
		untrack(() => steady.update(keys));
	});
</script>

<!-- They keep a size, because some widgets draw nothing without one. -->
<div class="pointer-events-none invisible fixed top-0 left-0 -z-10" aria-hidden="true">
	{#each watched as { id } (id)}
		<div class="absolute h-88 w-160 overflow-hidden contain-strict">
			<WidgetHost item={watcher(id)} {pause} />
		</div>
	{/each}
</div>
