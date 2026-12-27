/** A block of grid cells. `x` and `y` start at 0. `w` and `h` are numbers of cells. */
export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
}

/** A widget instance placed on a page. */
export interface Placement extends Rect {
	/** The instance id. It does not change during the life of the placement. */
	id: string;
	/** The widget id, which is the name of it's folder. */
	widget: string;
	/** The values of the widget settings for this placement, by key. */
	settings?: Record<string, string>;
	/** The id of the browser profile for its `api.webview` views. Not set for Default. */
	profile?: string;
	/** Only for a contextual area (see `areas.ts`): the widgets that take turns in it. */
	contexts?: AreaWidget[];
	/**
	 * The widgets above and below it. A swipe down shows the one above, and a swipe up the one below.
	 * They fill its cells, so their rects are not used. The first one is the nearest.
	 */
	above?: Placement[];
	below?: Placement[];
	/** Only for a contextual area: a widget beside it fills its cells while it has none to show. */
	givesSpace?: boolean;
}

/** A widget in a contextual area. It fills the area, so its rect is not used. */
export interface AreaWidget extends Placement {
	/** It shows while this program runs. Not set for the widget that shows the rest of the time. */
	program?: Pick<PageProgram, 'file' | 'name'>;
	/** True if it shows while it has something to show, as it tells with `api.idle`. */
	whenBusy?: true;
	/** True for a widget that 0.13.3 added for a swipe. It counts as one of `below`. */
	swipe?: true;
}

/** A program that turns the Edge to a page when it opens. */
export interface PageProgram {
	/** The file name of its executable, in lower case, for example `wow.exe`. */
	file: string;
	/** The name that people know it by. */
	name: string;
	/** True to ask on the Edge before the page turns. */
	ask?: boolean;
}

/** One swipeable page of the Edge display, or of Ambient. */
export interface Page {
	id: string;
	name: string;
	cols: number;
	rows: number;
	items: Placement[];
	/**
	 * Ambient pages only. The one widget that closed Ambient shows (`api.surface` is `ambient`). Its
	 * rect is not used. Without it, closed Ambient is empty.
	 */
	closed?: Placement;
	/** Edge pages only. The programs that open this page. A program is on one page at most. */
	programs?: PageProgram[];
}

export type GridSize = Pick<Page, 'cols' | 'rows'>;
