import { lockedLayouts } from '#lib/state/settings.svelte.ts';

/** The widgets that show now on each page that adapts, by page id. */
const shown = new Map<string, ReadonlySet<string>>();

/** Tells which widgets show on page `id`, for a lock that comes later. */
export const setShown = (id: string, ids: ReadonlySet<string>) => void shown.set(id, ids);

export const lockOf = (id: string): string[] | undefined => lockedLayouts.current[id];
export const isLocked = (id: string) => !!lockOf(id);

/** Keeps the layout of page `id` as it is now, or lets it follow the user again. */
export function toggleLock(id: string) {
	const { [id]: locked, ...others } = lockedLayouts.current;
	lockedLayouts.current = locked ? others : { ...others, [id]: [...(shown.get(id) ?? [])] };
}
