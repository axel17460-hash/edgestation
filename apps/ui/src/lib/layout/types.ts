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
	 * The widgets above and below it. A swipe down shows the one above, and a swipe up the one below.
	 * They fill its cells, so their rects are not used. The first one is the nearest.
	 */
	above?: Placement[];
	below?: Placement[];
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

/**
 * Something that goes on: a program that is open, or a widget that has something to show, such as
 * a call or a video.
 */
export type Moment = { program: Pick<PageProgram, 'file' | 'name'> } | { widget: string };

/** While `when` goes on, some widgets of the page make way for others (see `swaps.ts`). */
export interface Swap {
	id: string;
	when: Moment;
	/** The placement ids of the widgets that the user chose to leave. */
	takes: string[];
	/**
	 * The widgets that show then, each in its place. One with the id of a widget of the page is that
	 * widget, which moves there.
	 */
	puts: Placement[];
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
	/** Edge pages only. What changes on the page while something goes on. */
	swaps?: Swap[];
	/** Edge pages only. The programs that open this page. A program is on one page at most. */
	programs?: PageProgram[];
}

export type GridSize = Pick<Page, 'cols' | 'rows'>;
