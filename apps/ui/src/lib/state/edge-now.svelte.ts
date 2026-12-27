import { createSubscriber } from 'svelte/reactivity';
import type { EdgeNow } from '#lib/programs/now.ts';
import { watchEdgeNow } from '#lib/tauri/events.ts';

let now = $state.raw<EdgeNow>();

// Listen only while something in Settings reads it.
const subscribe = createSubscriber(() => watchEdgeNow((next) => (now = next)));

/** What the Edge shows now, in the settings window. Not set until the Edge answers. */
export const edgeNow = {
	get current() {
		subscribe();
		return now;
	}
};
