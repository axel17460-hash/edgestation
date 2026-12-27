import { SvelteMap } from 'svelte/reactivity';

/** What each widget last told with `api.idle`, by placement id. */
const told = new SvelteMap<string, boolean>();

/** True if the widget of placement `id` has nothing to show now, as it told with `api.idle`. */
export const isIdle = (id: string) => told.get(id) === true;

/** True if the widget of placement `id` told that it has something to show. */
export const isBusy = (id: string) => told.get(id) === false;

export const setIdle = (id: string, value: boolean | undefined) => {
	if (value === undefined) told.delete(id);
	else told.set(id, value);
};
