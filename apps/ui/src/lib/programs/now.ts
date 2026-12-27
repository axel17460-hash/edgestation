import type { PageView } from '#lib/layout/plan.ts';
import { sendEdgeNow } from '#lib/tauri/events.ts';

/** What the Edge shows now. */
export interface EdgeNow {
	/** The id of the open page. */
	open?: string;
	/** Each page that showed since the Edge started, by id. */
	pages: Record<string, PageView>;
}

/** Only the Edge window fills it. */
let now: EdgeNow = { pages: {} };

/** Sends everything to the settings window, for example when it opens. */
export const tellEverything = () => void sendEdgeNow(now).catch(console.error);

export function tellPage(id: string, view: PageView) {
	if (JSON.stringify(now.pages[id]) === JSON.stringify(view)) return;
	now = { ...now, pages: { ...now.pages, [id]: view } };
	tellEverything();
}

export function tellOpen(id: string | undefined) {
	if (now.open === id) return;
	now = { ...now, open: id };
	tellEverything();
}
