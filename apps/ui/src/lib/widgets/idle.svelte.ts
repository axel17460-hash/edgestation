import { SvelteSet } from 'svelte/reactivity';

const idle = new SvelteSet<string>();

/** True if the widget of placement `id` has nothing to show now, as it told with `api.idle`. */
export const isIdle = (id: string) => idle.has(id);

export function setIdle(id: string, value: boolean) {
	if (value) idle.add(id);
	else idle.delete(id);
}
