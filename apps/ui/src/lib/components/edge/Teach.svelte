<!--
	Lets the user teach the Edge what to show while something goes on. When a program or a video
	starts that the Edge does not know yet, a card asks once. After a yes, the user taps the widgets
	of the page that leave, then the ones that come in. The page keeps that as a swap (see
	`swaps.ts`). The user can ignore the card.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import SwapGrip from '#lib/components/SwapGrip.svelte';
	import WidgetGlyph from '#lib/components/WidgetGlyph.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { cellStyle, gridStyle } from '#lib/layout/grid.ts';
	import { capital, describe, momentKey, sameMoment, watchersOf } from '#lib/layout/swaps.ts';
	import type { Moment, Page } from '#lib/layout/types.ts';
	import { isQuiet, mayAsk } from '#lib/programs/ask.ts';
	import type { Running } from '#lib/programs/follower.ts';
	import { linkOf } from '#lib/programs/links.ts';
	import { frontProgram } from '#lib/programs/open.svelte.ts';
	import { asked, askOnEdge, pages } from '#lib/state/settings.svelte.ts';
	import { SwapDraft } from '#lib/state/swap-draft.svelte.ts';
	import { listOpenPrograms, stillRunning } from '#lib/tauri/open-programs.ts';
	import { isBusy } from '#lib/widgets/idle.svelte.ts';
	import { installed, widgetName } from '#lib/widgets/installed.svelte.ts';
	import { overlay } from '#lib/widgets/webview/motion.ts';

	/** The page that shows now. */
	let { page }: { page: Page } = $props();

	/** Large buttons, for a finger on the Edge. */
	const BUTTON = 'h-16 shrink-0 rounded-2xl px-7 text-xl';
	/** A program that the user only passes by is no reason to ask. */
	const FRONT_MS = 20_000;
	/** The card goes away without an answer, and the taps without a next one. */
	const ASK_MS = 30_000;
	const TEACH_MS = 120_000;
	const CHECK_MS = 3000;

	const manifests = $derived(new Map(installed.current.map((manifest) => [manifest.id, manifest])));

	interface Question {
		when: Moment;
		/** The process, for a program. */
		process?: Running;
	}
	let question = $state.raw<Question>();
	let draft = $state.raw<SwapDraft>();
	let second = $state(false);

	/** The moments that the card was about since they started. */
	const done = new Set<string>();

	/** True if the user decided about it on some page, or did not want to hear about it. */
	const isKnown = (when: Moment) =>
		pages.current.some((p) =>
			p.swaps?.some(
				(swap) =>
					sameMoment(swap.when, when) ||
					('widget' in when && swap.puts.some(({ widget }) => widget === when.widget))
			)
		);
	function ask(next: Question) {
		const key = momentKey(next.when);
		if (question || draft || done.has(key) || isKnown(next.when)) return;
		const before = asked.current[key];
		if (!askOnEdge.current || !mayAsk(before)) return;
		done.add(key);
		const name =
			'program' in next.when ? next.when.program.name : capital(describe(next.when, manifests));
		asked.current = { ...asked.current, [key]: { name, times: (before?.times ?? 0) + 1 } };
		question = next;
	}

	/* What starts. */

	/** The widgets that have something to show, but no place on this page. */
	const came = $derived(
		watchersOf(page, manifests)
			.filter(({ id, widget }) => manifests.get(widget)?.adapt?.arrives && isBusy(id))
			.map(({ widget }) => widget)
	);
	$effect(() => {
		const here = came;
		untrack(() => {
			for (const key of done) {
				if (key.startsWith('widget:') && !here.includes(key.slice(7))) done.delete(key);
			}
			if (question && 'widget' in question.when && !here.includes(question.when.widget)) {
				question = undefined;
			}
		});
		// After an answer about one of them, the next one can ask.
		if (!question && !draft) untrack(() => here.forEach((widget) => ask({ when: { widget } })));
	});

	$effect(() => {
		const process = frontProgram.current;
		if (!process || isQuiet(process.file) || linkOf(pages.current, process.file)) return;
		if (!untrack(() => askOnEdge.current)) return;
		const timer = setTimeout(() => {
			listOpenPrograms()
				.then((programs) => {
					const program = programs.find(({ file }) => file === process.file);
					if (program) ask({ when: { program }, process });
				})
				.catch(console.error);
		}, FRONT_MS);
		return () => clearTimeout(timer);
	});

	$effect(() => {
		if (!question) return;
		const { process } = question;
		const end = setTimeout(() => (question = undefined), ASK_MS);
		const check =
			process &&
			setInterval(() => {
				stillRunning([process])
					.then((alive) => {
						if (!alive.length && question?.process === process) question = undefined;
					})
					.catch(console.error);
			}, CHECK_MS);
		return () => {
			clearTimeout(end);
			clearInterval(check);
		};
	});

	/* What the user answers. */

	function never() {
		if (!question) return;
		const key = momentKey(question.when);
		asked.current = { ...asked.current, [key]: { ...asked.current[key], never: true } };
		question = undefined;
	}
	function teach() {
		if (!question) return;
		const { when } = question;
		draft = new SwapDraft(
			{
				pages: () => pages.current,
				page: () => page,
				manifests: () => manifests,
				name: widgetName
			},
			{ when }
		);
		second = false;
		question = undefined;
		wait();
	}
	function save() {
		if (draft) pages.current = draft.saved();
		draft = undefined;
	}

	let idle: ReturnType<typeof setTimeout> | undefined;
	function wait() {
		clearTimeout(idle);
		idle = setTimeout(() => (draft = undefined), TEACH_MS);
	}
	$effect(() => () => clearTimeout(idle));

	const what = $derived(
		draft?.when ? describe(draft.when, manifests) : question && describe(question.when, manifests)
	);
</script>

{#if question}
	<!-- Web views draw above the page, so they leave a hole for the card (see `overlay`). -->
	<div
		{@attach overlay}
		role="alertdialog"
		aria-labelledby="teach-title"
		class="fixed bottom-8 left-1/2 z-40 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-8 rounded-3xl border bg-card/95 p-4 pl-8 shadow-lg backdrop-blur-md"
		transition:fade={{ duration: 150 }}
	>
		<p id="teach-title" class="min-w-0 truncate text-2xl">
			<strong class="font-semibold">{capital(what ?? '')}.</strong> Show something for it?
		</p>
		<div class="flex shrink-0 gap-3">
			<Button variant="ghost" class={BUTTON} onclick={never}>Don't ask again</Button>
			<Button variant="outline" class={BUTTON} onclick={() => (question = undefined)}>
				Not now
			</Button>
			<Button class={BUTTON} onclick={teach}>Choose</Button>
		</div>
	</div>
{:else if draft}
	{@const steps = draft}
	<!-- A copy of the page in place of it, so that no widget takes a tap. -->
	<div
		{@attach overlay}
		role="alertdialog"
		aria-labelledby="teach-title"
		class="fixed inset-0 z-40 flex flex-col bg-background"
		transition:fade={{ duration: 150 }}
		onpointerdowncapture={wait}
	>
		<div class="grid min-h-0 flex-1 gap-3 p-3" style={gridStyle(page)}>
			{#each second ? steps.shown : steps.asIs as { id, widget, rect, comes, chosen, small } (id)}
				<div
					class={[
						'relative grid place-items-center overflow-hidden rounded-xl border-2',
						comes
							? 'border-amber-400 bg-[color-mix(in_oklab,var(--color-amber-400)_22%,var(--background))]'
							: chosen
								? 'border-dashed border-primary bg-background'
								: 'border-border bg-card'
					]}
					style={cellStyle(rect)}
				>
					<span class={['grid max-w-full justify-items-center gap-3 px-4', chosen && 'opacity-50']}>
						<WidgetGlyph
							{widget}
							class={['size-14', comes ? 'bg-amber-400' : 'bg-primary'].join(' ')}
						/>
						<span class="max-w-full truncate text-2xl font-medium">{widgetName(widget)}</span>
					</span>
					{#if chosen || small}
						<span class="absolute bottom-3 rounded-full bg-background px-4 py-1 text-lg">
							{small ? 'a bit small' : 'leaves'}
						</span>
					{/if}
					{#if !comes && !second}
						<button
							type="button"
							class="absolute inset-0 outline-none focus-visible:ring-4 focus-visible:ring-ring"
							aria-label={widgetName(widget)}
							aria-pressed={chosen}
							onclick={() => steps.toggle(id)}
						></button>
					{/if}
					{#if comes && second && steps.next(id)}
						<SwapGrip draft={steps} {id} grid={page} large />
					{/if}
				</div>
			{/each}
		</div>
		<div class="flex items-center gap-4 border-t bg-card p-4 pl-8">
			<p id="teach-title" class="shrink-0 text-2xl">
				{#if second}
					Tap what comes in.
				{:else}
					Tap the widgets that should leave while <strong class="font-semibold">{what}</strong>.
				{/if}
			</p>
			{#if second}
				<div
					class="flex min-w-0 flex-1 touch-pan-x [scrollbar-width:none] gap-3 overflow-x-auto py-1"
				>
					{#each steps.choices as { key, widget, on } (key)}
						<button
							type="button"
							aria-pressed={on}
							class={[
								'flex h-16 shrink-0 items-center gap-3 rounded-2xl border-2 px-5 text-xl transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring',
								on ? 'border-amber-400 bg-amber-400/20' : 'border-input'
							]}
							onclick={() => steps.pick(key)}
						>
							<WidgetGlyph {widget} class="size-7 {on ? 'bg-amber-400' : 'bg-primary'}" />
							{widgetName(widget)}
						</button>
					{/each}
				</div>
				{#if steps.full}<p class="shrink-0 text-xl text-amber-400">No room for more</p>{/if}
			{:else}
				<span class="flex-1"></span>
			{/if}
			{#if second}
				<Button variant="outline" class={BUTTON} onclick={() => (second = false)}>Back</Button>
				<Button class={BUTTON} disabled={!steps.swap} onclick={save}>Keep it</Button>
			{:else}
				<Button variant="outline" class={BUTTON} onclick={() => (draft = undefined)}>Cancel</Button>
				<Button class={BUTTON} disabled={!steps.takes.length} onclick={() => (second = true)}>
					Next
				</Button>
			{/if}
		</div>
	</div>
{/if}
