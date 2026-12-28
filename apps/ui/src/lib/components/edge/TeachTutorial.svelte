<!--
	A practice round of `Teach`, with the page of the user and a game that is not real. It uses the
	same card and the same steps as the real thing, and at the end the user starts and closes the game
	to see the page change. Nothing is saved. A card offers it once, after the other introductions,
	and Settings can start it at any time.
-->
<script lang="ts">
	import { fade } from 'svelte/transition';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { describe } from '#lib/layout/swaps.ts';
	import type { Moment, Page } from '#lib/layout/types.ts';
	import { communityIntroduced, teachIntroduced } from '#lib/state/settings.svelte.ts';
	import { SwapDraft } from '#lib/state/swap-draft.svelte.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { overlay } from '#lib/widgets/webview/motion.ts';
	import { ambientIntroShows } from './AmbientIntro.svelte';
	import EdgeDialog from './EdgeDialog.svelte';
	import TeachCard from './TeachCard.svelte';
	import TeachPicture from './TeachPicture.svelte';
	import TeachSteps from './TeachSteps.svelte';

	let {
		page,
		open = $bindable(false)
	}: {
		/** The page that shows now. */
		page: Page | undefined;
		/** True while the tutorial, or the card that offers it, shows. */
		open?: boolean;
	} = $props();

	/** Large buttons, for a finger on the Edge. */
	const BUTTON = 'h-16 shrink-0 rounded-2xl px-7 text-xl';
	/** The tutorial goes away when nobody touches it, so that the Edge is not stuck in it. */
	const IDLE_MS = 180_000;

	const GAME: Moment = { program: { file: '', name: 'a game' } };
	/** For a page without widgets. */
	const SAMPLE: Page = {
		id: 'practice',
		name: 'Practice',
		cols: 8,
		rows: 2,
		items: [
			{ id: 'practice-1', widget: 'clock', x: 0, y: 0, w: 2, h: 2 },
			{ id: 'practice-2', widget: 'media', x: 2, y: 0, w: 4, h: 2 },
			{ id: 'practice-3', widget: 'mixer', x: 6, y: 0, w: 2, h: 2 }
		]
	};

	const manifests = $derived(new Map(installed.current.map((manifest) => [manifest.id, manifest])));

	let stage = $state<'ask' | 'steps' | 'see'>();
	/** The page at the start. A swipe or a change in Settings does not change the practice. */
	let own = $state.raw<Page>(SAMPLE);
	let draft = $state.raw<SwapDraft>();
	/** True while the game that is not real is open. */
	let playing = $state(true);

	const offers = $derived(
		!stage && !teachIntroduced.current && communityIntroduced.current && !ambientIntroShows()
	);
	$effect(() => {
		open = offers || !!stage;
	});

	export function start() {
		teachIntroduced.current = true;
		own = page?.items.length ? page : SAMPLE;
		draft = undefined;
		stage = 'ask';
		wait();
	}
	function choose() {
		const [practice, known] = [own, manifests];
		draft = new SwapDraft(
			{
				pages: () => [practice],
				page: () => practice,
				manifests: () => known,
				name: widgetName
			},
			{ when: GAME }
		);
		stage = 'steps';
	}
	function see() {
		playing = true;
		stage = 'see';
	}
	function stop() {
		clearTimeout(idle);
		stage = undefined;
		draft = undefined;
	}

	let idle: ReturnType<typeof setTimeout> | undefined;
	function wait() {
		clearTimeout(idle);
		idle = setTimeout(stop, IDLE_MS);
	}
	$effect(() => () => clearTimeout(idle));

	/** What to do now, in the second and the third part. */
	const hint = (second: boolean) =>
		second
			? !draft?.swap
				? 'Pick one or more from the row at the bottom.'
				: draft.puts.length > 1
					? 'Drag the line between two yellow widgets to share the space, then tap Keep it.'
					: 'Yellow is what comes in. Pick another one, or tap Keep it.'
			: draft?.takes.length
				? 'Good. Tap more if they should leave together, then tap Next.'
				: 'Tap a widget that you do not need while you play.';
</script>

{#snippet strip(part: number, text: string)}
	<div class="flex shrink-0 items-center gap-5 bg-primary px-8 py-3 text-primary-foreground">
		<GraduationCap class="size-8 shrink-0" aria-hidden="true" />
		<p class="shrink-0 text-xl font-semibold">Practice, {part} of 4</p>
		<p class="min-w-0 flex-1 text-2xl" aria-live="polite">{text}</p>
		<Button
			variant="ghost"
			class="h-12 shrink-0 rounded-xl px-5 text-lg hover:bg-primary-foreground/15 hover:text-primary-foreground"
			onclick={stop}
		>
			Stop
		</Button>
	</div>
{/snippet}

{#if offers}
	<!-- Web views draw above the page, so they leave a hole for the backdrop (see `overlay`). -->
	<EdgeDialog
		backdropClass="fixed z-50 items-center"
		attach={overlay}
		role="dialog"
		aria-modal="true"
		aria-labelledby="teach-intro-title"
		aria-describedby="teach-intro-text"
		class="flex w-[min(50rem,100%)] flex-col gap-6 p-8"
	>
		<div class="flex items-start gap-5">
			<GraduationCap class="size-12 shrink-0 text-primary" aria-hidden="true" />
			<div class="grid gap-2">
				<h2 id="teach-intro-title" class="text-3xl font-semibold">Teach the Edge</h2>
				<p id="teach-intro-text" class="text-xl text-muted-foreground">
					When you start a game or pop out a video, some widgets can make way for others, and come
					back after. Try it once with a pretend game. Nothing is saved. You can also do it later,
					from Settings > Pages.
				</p>
			</div>
		</div>
		<div class="flex justify-end gap-3">
			<Button variant="outline" class={BUTTON} onclick={() => (teachIntroduced.current = true)}>
				Not now
			</Button>
			<Button class={BUTTON} onclick={start}>Try it</Button>
		</div>
	</EdgeDialog>
{:else if stage === 'ask'}
	<!-- The page stays in view, but takes no taps. -->
	<div
		{@attach overlay}
		class="fixed inset-0 z-40 bg-background/60"
		transition:fade={{ duration: 150 }}
	>
		{@render strip(
			1,
			'You started a game. After about 20 seconds, the Edge asks this. Tap Choose.'
		)}
	</div>
	<TeachCard what={describe(GAME, manifests)} onchoose={choose} />
{:else if stage === 'steps' && draft}
	<TeachSteps page={own} {draft} ontouch={wait} oncancel={stop} onkeep={see}>
		{#snippet top(second)}
			{@render strip(second ? 3 : 2, hint(second))}
		{/snippet}
	</TeachSteps>
{:else if stage === 'see' && draft}
	<div
		{@attach overlay}
		role="dialog"
		aria-labelledby="teach-see-title"
		class="fixed inset-0 z-40 flex flex-col bg-background"
		onpointerdowncapture={wait}
	>
		{@render strip(
			4,
			playing
				? 'This is your page while the game is open. Now close the game.'
				: 'The game is closed, so your page is back. That is all there is to it.'
		)}
		<TeachPicture
			page={own}
			items={playing ? draft.shown : draft.asIs.map((item) => ({ ...item, chosen: false }))}
		/>
		<div class="flex items-center gap-4 border-t bg-card p-4 pl-8">
			<p id="teach-see-title" class="min-w-0 flex-1 text-2xl">
				{#if playing}
					<strong class="font-semibold">A game is open.</strong>
				{:else}
					This was practice, so nothing is saved. What you teach for real is in
					<strong class="font-semibold">Settings > Pages</strong>, to change or remove.
				{/if}
			</p>
			{#if playing}
				<Button class={BUTTON} onclick={() => (playing = false)}>Close the game</Button>
			{:else}
				<Button variant="outline" class={BUTTON} onclick={() => (playing = true)}>
					Start the game again
				</Button>
				<Button class={BUTTON} onclick={stop}>Done</Button>
			{/if}
		</div>
	</div>
{/if}
