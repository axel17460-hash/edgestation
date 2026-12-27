import type { WidgetManifest } from '#lib/widgets/types.ts';
import { shareSpace } from './areas';
import { widgetSize } from './defaults';
import type { GridSize, Page, Placement, Rect, Space } from './types';

/**
 * A page that adapts shares its space by what goes on. No widget has a rule of its own here. All
 * comes from what a widget tells (`api.idle`), from its manifest (`adapt`), from what the user does
 * and from what they set by hand (`Page.spaces`):
 * - a widget with nothing to show leaves,
 * - a widget with news is *live*: it gets the space that it likes,
 * - the others are *calm*: they give space, down to the least that they need.
 *
 * The layout of the user is the one at rest. It changes only as much as the live widgets need.
 */

/** True if `page` adapts. All pages of the Edge do, until the user says no. */
export const pageAdapts = (page: Page) => page.adapts ?? true;

type Size = { w: number; h: number };

/** The sizes in manifests are for a page of 8 × 2 cells, the grid of a new page. */
const COLS = 8;

/** How a widget takes part. The sizes are in cells of an 8 × 2 page. */
export interface Traits {
	/** The smallest size that is still useful. */
	least: Size;
	/** The size that it likes. More does not help it. */
	best: Size;
	/** For a picture: its width divided by its height. It fills the height of the page. */
	ratio?: number;
}

/** The traits of a widget. What its manifest does not tell follows from its size. */
export function traitsOf(manifest: Partial<WidgetManifest> = {}): Traits {
	const size = widgetSize(manifest);
	const web = manifest.permissions?.includes('webview');
	return {
		// A web page needs the full height.
		least: manifest.adapt?.least ?? {
			w: Math.ceil(size.w / 2),
			h: web ? 2 : Math.ceil(size.h / 2)
		},
		best: manifest.adapt?.best ?? size,
		ratio: manifest.adapt?.ratio
	};
}

/** A widget that shows now. */
export interface Unit extends Rect, Traits {
	id: string;
	/** True if it has news. */
	live: boolean;
	/** When the user last touched it, or it last had news. The latest goes first. */
	rank: number;
	/** What the user set by hand. */
	space?: Space;
	/** It came by itself. Its rect is the place of the widget that it stands in for, if any. */
	guest?: 'alone' | 'stands-in';
}

/**
 * The places of `units` by id. A widget without a place does not show. `items` are the widgets of
 * the page as the user placed them. `colsFor` gives the columns that a picture as high as the page
 * needs. The widgets keep their order from left to right.
 */
export function adapt(
	grid: GridSize,
	items: Rect[],
	units: Unit[],
	colsFor: (ratio: number) => number
): Map<string, Rect> {
	const wants = ({ live, space, w, h, best, ratio }: Unit) =>
		live && space === 'first' && (!!ratio || w < best.w || h < Math.min(best.h, grid.rows));
	return units.some((unit) => unit.guest === 'alone' || wants(unit))
		? aroundLive(grid, items, units, colsFor)
		: atRest(grid, items, units);
}

/** The layout of the user, without the widgets that have nothing to show. */
function atRest(grid: GridSize, items: Rect[], units: Unit[]): Map<string, Rect> {
	const same = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y;
	const cells = items.map((item, i): Placement & { unit?: Unit } => ({
		...{ x: item.x, y: item.y, w: item.w, h: item.h, id: `${i}`, widget: '', givesSpace: true },
		unit: units.find((unit) => same(unit, item))
	}));
	const blocks = blocksOf(grid, cells);
	// Cells that the user left empty stay so.
	const kept = blocks.filter(({ items }) => !items.length || items.some(({ unit }) => unit));
	const free = grid.cols - kept.reduce((sum, { w }) => sum + w, 0);
	const wish = ({ items }: (typeof kept)[number]) =>
		Math.max(...items.map(({ unit }) => (unit ? (fixed(unit) ? 0 : unit.best.w) : -1)));
	const growing = kept
		.filter(({ items }) => items.length)
		.sort((a, b) => wish(b) - wish(a) || b.w - a.w)[0];

	const rects = new Map<string, Rect>();
	let x = 0;
	for (const block of kept) {
		const grow = block === growing ? free : 0;
		// In a block, the widget above, below or beside a hidden one gets its cells.
		const gone = new Set(block.items.filter(({ unit }) => !unit).map(({ id }) => id));
		for (const item of shareSpace(block.items, gone)) {
			const unit = cells.find(({ id }) => id === item.id)?.unit;
			if (!unit) continue;
			const last = item.x + item.w === block.x + block.w;
			rects.set(unit.id, {
				x: item.x - block.x + x,
				y: item.y,
				w: item.w + (last ? grow : 0),
				h: item.h
			});
		}
		x += block.w + grow;
	}
	return rects;
}

const fixed = ({ space }: Unit) => space === 'keep' || space === 'small';

/** Cuts the grid where no widget crosses, into blocks of whole columns, from left to right. */
function blocksOf<T extends Rect>(grid: GridSize, items: T[]) {
	const cuts = Array.from({ length: grid.cols + 1 }, (_, x) => x).filter(
		(x) => !items.some((item) => item.x < x && x < item.x + item.w)
	);
	return cuts.slice(0, -1).map((x, i) => {
		const w = cuts[i + 1] - x;
		return { x, w, items: items.filter((item) => item.x >= x && item.x < x + w) };
	});
}

/** A widget with its own columns, or several on top of each other. */
interface Column {
	units: Unit[];
	w: number;
}

/** The live widgets as large as they like, and the calm ones small beside them. */
function aroundLive(
	grid: GridSize,
	items: Rect[],
	units: Unit[],
	colsFor: (ratio: number) => number
): Map<string, Rect> {
	const cols = (n: number) => Math.max(1, Math.round((n * grid.cols) / COLS));
	/** The rows of a small widget, and how many are on top of each other. */
	const high = Math.max(1, Math.floor(grid.rows / 2));
	const deep = Math.floor(grid.rows / high);

	const least = (unit: Unit) =>
		Math.min(
			grid.cols,
			unit.space === 'keep'
				? unit.w
				: unit.ratio
					? colsFor(unit.ratio)
					: cols((unit.space === 'first' ? unit.best : unit.least).w)
		);
	const isLow = ({ space, h, ratio, least }: Unit) =>
		deep > 1 && !ratio && space !== 'first' && (space === 'keep' ? h <= high : least.h <= 1);

	const active = (unit: Unit) => unit.live || unit.space === 'first';
	const by =
		(...keys: ((unit: Unit) => number)[]) =>
		(a: Unit, b: Unit) =>
			keys.reduce((order, key) => order || key(b) - key(a), 0);

	/** Widgets that got their own columns although they are low, with the space that is left. */
	const alone = new Set<string>();
	const widths = new Map(units.map((unit) => [unit.id, least(unit)]));
	const width = (unit: Unit) => widths.get(unit.id)!;
	function columnsOf(shown: Unit[]): Column[] {
		const low = shown.filter((unit) => isLow(unit) && !alone.has(unit.id));
		const own = shown.filter((unit) => !low.includes(unit));
		low.sort((a, b) => width(b) - width(a) || b.x - a.x || a.y - b.y);
		const stacks: Column[] = [];
		for (let i = 0; i < low.length; i += deep) {
			const stack = low.slice(i, i + deep);
			stacks.push({ units: stack, w: Math.max(...stack.map(width)) });
		}
		return [...own.map((unit) => ({ units: [unit], w: width(unit) })), ...stacks];
	}
	const free = () => grid.cols - columnsOf(shown).reduce((sum, { w }) => sum + w, 0);

	// Who shows: what the user set, then a picture, then what has news, then the last used.
	const set = ({ space }: Unit) => (space === 'keep' || space === 'first' ? 1 : 0);
	const shown: Unit[] = [];
	for (const unit of [...units].sort(
		by(
			set,
			(u) => (u.live && u.ratio ? 1 : 0),
			(u) => (active(u) ? 1 : 0),
			({ rank }) => rank
		)
	)) {
		shown.push(unit);
		if (free() < 0) shown.pop();
	}

	// Who grows with the space that is left, up to what they like.
	const growing = shown
		.filter((unit) => !fixed(unit) && !unit.ratio)
		.sort(
			by(
				({ space }) => (space === 'first' ? 1 : 0),
				(u) => (u.live ? 1 : 0),
				({ best }) => best.w,
				({ rank }) => rank
			)
		);
	for (const unit of growing) {
		alone.add(unit.id);
		if (free() < 0) alone.delete(unit.id);
		else if (!isLow(unit) || alone.has(unit.id)) {
			const more = Math.max(0, Math.min(free(), cols(unit.best.w) - width(unit)));
			widths.set(unit.id, width(unit) + more);
		}
	}
	const columns = columnsOf(shown);
	// Then somebody gets what nobody asked for.
	const rest = grid.cols - columns.reduce((sum, { w }) => sum + w, 0);
	const taker =
		columns.find(({ units }) => units.length === 1 && units[0] === growing[0]) ??
		columns.find(({ units }) => units.includes(growing[0])) ??
		columns[0];
	if (taker) taker.w += rest;

	// A guest that stands in for nobody comes where the widest widget of the user is.
	const widest = [...items].sort((a, b) => b.w - a.w)[0]?.x ?? 0;
	const at = ({ units }: Column) =>
		Math.max(...units.map((unit) => (unit.guest === 'alone' ? widest + 0.5 : unit.x)));
	const rects = new Map<string, Rect>();
	let x = 0;
	for (const { w, units } of columns.sort((a, b) => at(a) - at(b))) {
		units.forEach(({ id }, i) => {
			const y = i * high;
			// The last one of a stack fills it.
			rects.set(id, { x, y, w, h: i === units.length - 1 ? grid.rows - y : high });
		});
		x += w;
	}
	return rects;
}

/** What a page that adapts knows of an installed widget. */
export type Manifests = Partial<WidgetManifest>[];

const allOf = (items: Placement[]) => items.flatMap((item) => [item, ...(item.contexts ?? [])]);

/** The placement id of a widget that comes to page `page` by itself. */
export const guestId = (page: Page, widget: string) => `${page.id}-${widget}`;

/**
 * The widgets that can come to `page` by themselves (`adapt.arrives`), without those that the page
 * has. They get the settings of the widget that they stand in for, for example the code of the same
 * program. The user can keep one away.
 */
export function guestsOf(page: Page, installed: Manifests): Placement[] {
	const all = allOf(page.items);
	return installed
		.filter(({ id, adapt }) => id && adapt?.arrives && !all.some((item) => item.widget === id))
		.filter(({ id }) => page.spaces?.[guestId(page, id!)] !== 'never')
		.map(({ id, adapt }) => {
			const other = all.find(({ widget }) => adapt?.replaces?.includes(widget));
			return {
				...{ id: guestId(page, id!), widget: id!, x: 0, y: 0, w: 1, h: 1 },
				...(other?.settings && { settings: other.settings })
			};
		});
}
