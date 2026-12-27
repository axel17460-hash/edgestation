import { sendEdgeNow } from '#lib/tauri/events.ts';

/** What the Edge shows now. */
export interface EdgeNow {
	/** The id of the open page. */
	open?: string;
	/** The ids of the swaps that show on each page, by page id. */
	swaps: Record<string, string[]>;
}

/** Only the Edge window fills it. */
let now: EdgeNow = { swaps: {} };

/** Sends everything to the settings window, for example when it opens. */
export const tellEverything = () => void sendEdgeNow(now).catch(console.error);

export function tellSwaps(page: string, ids: string[]) {
	if ((now.swaps[page] ?? []).join() === ids.join()) return;
	now = { ...now, swaps: { ...now.swaps, [page]: ids } };
	tellEverything();
}

export function tellOpen(id: string | undefined) {
	if (now.open === id) return;
	now = { ...now, open: id };
	tellEverything();
}
