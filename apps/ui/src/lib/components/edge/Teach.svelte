<!--
	Lets the user teach the Edge what to show while something goes on. When a program or a video
	starts that the Edge does not know yet, a card asks once. After a yes, the user taps the widgets
	of the page that leave, then the ones that come in. The page keeps that as a swap (see
	`swaps.ts`). The user can ignore the card.
-->
<script lang="ts">
	import { untrack } from 'svelte';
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
	import TeachCard from './TeachCard.svelte';
	import TeachSteps from './TeachSteps.svelte';

	let {
		page,
		paused = false
	}: {
		/** The page that shows now. */
		page: Page;
		/** Asks nothing, for example while the tutorial is open. */
		paused?: boolean;
	} = $props();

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
		if (paused || question || draft || done.has(key) || isKnown(next.when)) return;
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
		if (!question && !draft && !paused)
			untrack(() => here.forEach((widget) => ask({ when: { widget } })));
	});

	$effect(() => {
		const process = frontProgram.current;
		if (paused || !process || isQuiet(process.file) || linkOf(pages.current, process.file)) return;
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

{#if question && !paused}
	<TeachCard
		what={what ?? ''}
		onnever={never}
		onlater={() => (question = undefined)}
		onchoose={teach}
	/>
{:else if draft}
	<TeachSteps {page} {draft} ontouch={wait} oncancel={() => (draft = undefined)} onkeep={save} />
{/if}
