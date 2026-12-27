import { newId, removeIn } from '#lib/lists.ts';
import type { WidgetManifest } from '#lib/widgets/types.ts';
import { widgetSize } from './defaults';
import { clampRect, isFree, overlaps } from './grid';
import type { GridSize, Moment, Page, Placement, Rect, Swap } from './types';

/**
 * A page is as the user made it. While something goes on, a swap of the user lets some widgets make
 * way for others. Then the page comes back. Nothing else changes a page.
 */

export type Manifests = ReadonlyMap<string, Partial<WidgetManifest>>;

/** Names a moment in saved settings and in lists. */
export const momentKey = (when: Moment) =>
	'program' in when ? `program:${when.program.file}` : `widget:${when.widget}`;

export const sameMoment = (a: Moment, b: Moment) => momentKey(a) === momentKey(b);

/** Tells what goes on, such as `Notepad is open` or `a video plays`. */
export const describe = (when: Moment, manifests: Manifests) => {
	if ('program' in when) return `${when.program.name} is open`;
	const manifest = manifests.get(when.widget);
	return manifest?.adapt?.when ?? `${manifest?.name ?? when.widget} has something to show`;
};

/** `a video plays` as the start of a sentence. */
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const plays = (manifest: Partial<WidgetManifest>) => manifest.adapt?.live === 'media';

/** True if the widget tells when it has something to show. Then it can be a moment. */
export const tells = (manifest: Partial<WidgetManifest> = {}) =>
	!!manifest.idle || !!manifest.adapt?.arrives || plays(manifest);

const isOwn = (page: Page, id: string) => page.items.some((item) => item.id === id);

/** The widgets that only the swaps of `page` show, each once. */
export const ownPuts = (page: Page): Placement[] => [
	...new Map(
		(page.swaps ?? [])
			.flatMap(({ puts }) => puts)
			.filter(({ id }) => !isOwn(page, id))
			.map((put) => [put.id, put])
	).values()
];

/** The files of the programs that change one of `pages`. */
export const swapPrograms = (pages: Page[]) =>
	pages.flatMap((page) =>
		(page.swaps ?? []).flatMap(({ when }) => ('program' in when ? [when.program.file] : []))
	);

/** All cells that `swap` needs: the ones that its widgets leave, and the ones that they get. */
const areaOf = (page: Page, { takes, puts }: Swap): Rect[] => [
	...page.items.filter(({ id }) => takes.includes(id)),
	...puts
];

const share = (page: Page, a: Swap, b: Swap) =>
	areaOf(page, a).some((rect) => areaOf(page, b).some((other) => overlaps(rect, other)));

/** The widgets of `page` that leave with `swap`: the chosen ones, and the ones that it covers. */
export const leaving = (page: Page, swap: Swap): Placement[] =>
	page.items.filter(
		(item) => !isFree(areaOf(page, swap), item) && !swap.puts.some(({ id }) => id === item.id)
	);

/** True if `a` shows all widgets that `b` shows, and more. */
const showsMore = (a: Swap, b: Swap) =>
	a.puts.length > b.puts.length &&
	b.puts.every(({ widget }) => a.puts.some((put) => put.widget === widget));

/** What a page shows. A widget without a place does not show. */
export interface Shown {
	/** The places by placement id. */
	places: Map<string, Rect>;
	/** The swaps that show. */
	swaps: Swap[];
}

/**
 * What `page` shows with the swaps `on`, the last one that started first. Two swaps in different
 * places both show. For a shared place, the last one that started gets it, and the other one shows
 * nothing until that one ends. But a swap that also shows all of another one goes before that one,
 * for example a video with its subtitles before the video alone.
 */
export function show(page: Page, on: Swap[]): Shown {
	const order = new Set<Swap>();
	for (const swap of on) {
		for (const other of on)
			if (showsMore(other, swap) && share(page, other, swap)) order.add(other);
		order.add(swap);
	}
	const taken: Rect[] = [];
	const swaps: Swap[] = [];
	for (const swap of order) {
		const area = areaOf(page, swap);
		if (!area.every((rect) => isFree(taken, rect))) continue;
		swaps.push(swap);
		taken.push(...area);
	}
	const places = new Map<string, Rect>();
	for (const item of page.items) if (isFree(taken, item)) places.set(item.id, rectOf(item));
	for (const put of swaps.flatMap(({ puts }) => puts)) {
		if (!places.has(put.id)) places.set(put.id, rectOf(put));
	}
	return { places, swaps };
}

const rectOf = ({ x, y, w, h }: Rect): Rect => ({ x, y, w, h });

/** The space around and between the widgets of a page, as `p-3` and `gap-3` in `GridPage`. */
const GAP = 12;
const EDGE = { width: 2560, height: 720 };

/** The number of columns that a picture as high as the page fills on the Edge. */
function pictureCols({ cols }: GridSize, ratio: number) {
	const col = (EDGE.width - GAP) / cols;
	return Math.min(cols, Math.max(1, Math.round(((EDGE.height - 2 * GAP) * ratio + GAP) / col)));
}

/** The sizes in manifests are for a page of 8 columns, the grid of a new page. */
const COLS = 8;
const scaled = ({ cols }: GridSize, n: number) => Math.max(1, Math.round((n * cols) / COLS));

/** The number of columns that a widget likes. */
export const likes = (grid: GridSize, manifest: Partial<WidgetManifest> = {}) =>
	manifest.adapt?.ratio
		? pictureCols(grid, manifest.adapt.ratio)
		: scaled(grid, manifest.adapt?.best?.w ?? widgetSize(manifest).w);

/** True if a widget has fewer columns than it needs to be useful. */
export const isSmall = (grid: GridSize, rect: Rect, manifest: Partial<WidgetManifest> = {}) =>
	rect.w <
	(manifest.adapt?.ratio
		? likes(grid, manifest) - 1
		: scaled(grid, manifest.adapt?.least?.w ?? Math.ceil(widgetSize(manifest).w / 2)));

/** The smallest rect around `a` and `b`. */
function around(a: Rect, b: Rect): Rect {
	const x = Math.min(a.x, b.x);
	const y = Math.min(a.y, b.y);
	return {
		...{ x, y },
		w: Math.max(a.x + a.w, b.x + b.w) - x,
		h: Math.max(a.y + a.h, b.y + b.h) - y
	};
}

/** Joins the places `left` to larger ones, without the cells of `others`. The largest goes first. */
function join(left: Rect[], others: Rect[]): Rect[] {
	const rects = left.map(rectOf);
	for (let i = 0; i < rects.length; i++) {
		for (let k = i + 1; k < rects.length; k++) {
			const joined = around(rects[i], rects[k]);
			if (!isFree(others, joined)) continue;
			rects.splice(k, 1);
			rects[i] = joined;
			// The larger place can now reach the ones that it did not reach before.
			i = -1;
			break;
		}
	}
	return rects.sort((a, b) => b.w * b.h - a.w * a.h);
}

/** Shares `place` between `cols.length` widgets. Those that find no cell get no rect. */
function divide(place: Rect, cols: number[]): Rect[] {
	if (cols.length > place.w) {
		// Too narrow for columns, so each gets one cell.
		return Array.from({ length: Math.min(cols.length, place.w * place.h) }, (_, i) => ({
			x: place.x + Math.floor(i / place.h),
			y: place.y + (i % place.h),
			w: 1,
			h: 1
		}));
	}
	let { x, w: left } = place;
	let sum = cols.reduce((a, b) => a + b, 0);
	return cols.map((wants, i) => {
		const after = cols.length - i - 1;
		const w = after ? Math.min(left - after, Math.max(1, Math.round((left * wants) / sum))) : left;
		const rect = { x, y: place.y, w, h: place.h };
		x += w;
		left -= w;
		sum -= wants;
		return rect;
	});
}

/**
 * The places of `widgets` in the space that the widgets `takes` of `page` leave. `cols` are the
 * columns that a widget likes. A widget without a place finds no room there.
 */
export function arrange(
	page: Page,
	takes: string[],
	widgets: { id: string; cols: number }[]
): Map<string, Rect> {
	const places = join(
		page.items.filter(({ id }) => takes.includes(id)),
		page.items.filter(({ id }) => !takes.includes(id))
	);
	const rects = new Map<string, Rect>();
	places.forEach((place, i) => {
		const here = widgets.filter((_, k) => k % places.length === i);
		const parts = here.length
			? divide(
					place,
					here.map(({ cols }) => cols)
				)
			: [];
		parts.forEach((rect, k) => rects.set(here[k].id, rect));
	});
	return rects;
}

/**
 * Fits the swaps of `page` to its new layout. A swap whose widgets moved gets the space that they
 * leave now, shared as before. `before` is the page with the old layout.
 */
export function rearrange(before: Page, page: Page): Page {
	if (!page.swaps) return page;
	const old = new Map(before.items.map((item) => [item.id, item]));
	const moved = ({ id, x, y, w, h }: Placement) => {
		const from = old.get(id);
		return from && (from.x !== x || from.y !== y || from.w !== w || from.h !== h);
	};
	const swaps = page.swaps.map((swap) => {
		if (!page.items.some((item) => swap.takes.includes(item.id) && moved(item))) {
			return { ...swap, puts: swap.puts.map((put) => ({ ...put, ...clampRect(page, put) })) };
		}
		const rects = arrange(
			page,
			swap.takes,
			swap.puts.map(({ id, w }) => ({ id, cols: w }))
		);
		return { ...swap, puts: swap.puts.map((put) => ({ ...put, ...rects.get(put.id) })) };
	});
	return { ...page, swaps };
}

/** Adds `swap` to `page`, or changes the one with its id. */
export function saveSwap(page: Page, swap: Swap): Page {
	const swaps = page.swaps ?? [];
	return {
		...page,
		swaps: swaps.some(({ id }) => id === swap.id)
			? swaps.map((old) => (old.id === swap.id ? swap : old))
			: [...swaps, swap]
	};
}

export const removeSwap = (page: Page, id: string): Page => ({
	...page,
	swaps: removeIn(page.swaps ?? [], id)
});

/** The placement id of a widget that the page keeps ready, to know when it has something to show. */
export const watcherId = (page: Pick<Page, 'id'>, widget: string) => `${page.id}-${widget}`;

/** The settings for a new placement of `widget`, from another one of the same program, if any. */
function settingsFor(pages: Page[], widget: string, manifests: Manifests) {
	const all = pages.flatMap((page) => [...page.items, ...ownPuts(page)]);
	const { settings, profile } =
		all.find((item) => item.widget === widget && item.settings) ??
		all.find((item) => manifests.get(widget)?.adapt?.replaces?.includes(item.widget)) ??
		({} as Partial<Placement>);
	return { ...(settings && { settings }), ...(profile && { profile }) };
}

/**
 * A new placement of `widget` for a swap of `page`. A widget that tells when it has something to
 * show has one placement for all swaps, so that it stays mounted when it comes in.
 */
export const newPut = (
	pages: Page[],
	page: Page,
	widget: string,
	manifests: Manifests
): Placement => ({
	...(ownPuts(page).find((put) => put.id === watcherId(page, widget)) ?? {
		id: tells(manifests.get(widget)) ? watcherId(page, widget) : newId(),
		widget,
		...settingsFor(pages, widget, manifests)
	}),
	...{ x: 0, y: 0, w: 1, h: 1 }
});

/**
 * The widgets that `page` must keep mounted although it does not show them, to know when they have
 * something to show: those that a swap waits for, and those that can come by themselves
 * (`adapt.arrives`), which the Edge asks about.
 */
export function watchersOf(page: Page, manifests: Manifests): Placement[] {
	const waits = new Set(
		(page.swaps ?? []).flatMap(({ when }) => ('widget' in when ? [when.widget] : []))
	);
	return [...manifests]
		.filter(([id, manifest]) => (waits.has(id) && !plays(manifest)) || manifest.adapt?.arrives)
		.filter(([id]) => !page.items.some(({ widget }) => widget === id))
		.map(([id]) => newPut([page], page, id, manifests))
		.filter(({ id, widget }) => id === watcherId(page, widget));
}
