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
	/**
	 * True if it shows only while it has something to show, such as a call. The rest of the time the
	 * widgets beside it take its space (see `present`). Not set for what the manifest says.
	 */
	comesAndGoes?: boolean;
	/**
	 * The widgets above and below it. A swipe down shows the one above, and a swipe up the one below.
	 * They fill its cells, so their rects are not used. The first one is the nearest.
	 */
	above?: Placement[];
	below?: Placement[];
}

/** A program that brings a page while it is open. */
export interface PageProgram {
	/** The file name of its executable, in lower case, for example `wow.exe`. */
	file: string;
	/** The name that people know it by. */
	name: string;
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
	/**
	 * Edge pages only. The page shows while one of these programs is open, and all of `moments` go on.
	 * A page without both shows the rest of the time, or when the user taps it.
	 */
	programs?: PageProgram[];
	/**
	 * Edge pages only. The ids of widgets that tell when something goes on, such as a video or a call
	 * (see `moments.ts`).
	 */
	moments?: string[];
}

export type GridSize = Pick<Page, 'cols' | 'rows'>;
