import { newId } from '#lib/lists.ts';
import { findSpot } from './grid';
import type { AreaWidget, Page, Placement, Rect } from './types';

/** When a widget of an area shows. Empty for the rest of the time. */
export type AreaTime = Pick<AreaWidget, 'program' | 'whenBusy'>;

/** The widget id of a contextual area. No widget folder can have it, because of the `@`. */
export const AREA = '@contextual';

/** The size of a new area: the end of a page with the grid of a new Edge page. */
const SIZE = { w: 4, h: 2 };

/** True for the widget that an area shows the rest of the time. */
export const isUsual = (context: AreaWidget) => !context.program && !context.whenBusy;

export const isArea = (item: Placement) => item.widget === AREA;

const areaWidget = (widget: string, time: AreaTime): AreaWidget => ({
	id: newId(),
	widget,
	x: 0,
	y: 0,
	w: 1,
	h: 1,
	...time
});

/** A new area at the spot that suits its size best, without widgets. */
export const newArea = (page: Page): Placement => ({
	id: newId(),
	widget: AREA,
	...findSpot(page, page.items, SIZE.w, SIZE.h),
	contexts: []
});

/**
 * The widget that `area` shows while the programs `open` run, the last used one first. A widget
 * that shows while it has something to show comes before them, and `idle` tells if it has nothing.
 * Without a program of the area, it is the widget for the other times. A program whose widget is
 * not picked yet changes nothing. An empty area shows none.
 */
export function shownIn(
	area: Placement,
	open: string[],
	idle: (id: string) => boolean
): AreaWidget | undefined {
	const contexts = (area.contexts ?? []).filter((context) => context.widget);
	const busy = contexts.find((context) => context.whenBusy && !idle(context.id));
	if (busy) return busy;
	for (const file of open) {
		const context = contexts.find(({ program }) => program?.file === file);
		if (context) return context;
	}
	return contexts.find(isUsual);
}

const editArea = (page: Page, id: string, fn: (contexts: AreaWidget[]) => AreaWidget[]): Page => ({
	...page,
	items: page.items.map((item) =>
		item.id === id ? { ...item, contexts: fn(item.contexts ?? []) } : item
	)
});

/**
 * Sets the widget that area `id` shows at `time`. An empty widget id is one to pick later. A new
 * widget gets a new placement id, so it starts with its default settings.
 */
export const setAreaWidget = (page: Page, id: string, widget: string, time: AreaTime = {}) =>
	editArea(page, id, (contexts) => {
		const same = (context: AreaWidget) =>
			context.program?.file === time.program?.file && !!context.whenBusy === !!time.whenBusy;
		const old = contexts.find(same);
		if (!old) return [...contexts, areaWidget(widget, time)];
		if (old.widget === widget) return contexts;
		return contexts.map((context) => (same(context) ? areaWidget(widget, time) : context));
	});

/** Removes widget `context` from area `id`, with its program. */
export const removeFromArea = (page: Page, id: string, context: string) =>
	editArea(page, id, (contexts) => contexts.filter((c) => c.id !== context));

export const setGivesSpace = (page: Page, id: string, givesSpace: boolean): Page => ({
	...page,
	items: page.items.map((item) => (item.id === id ? { ...item, givesSpace } : item))
});

/**
 * Puts an area in the place of widget `id`, which then shows only while it has something to show.
 * A widget beside it gets the space at the other times. The widget keeps its placement id, and so
 * its settings and data.
 */
export const showWhenBusy = (page: Page, id: string): Page => ({
	...page,
	items: page.items.map((item) => {
		if (item.id !== id || isArea(item)) return item;
		const { x, y, w, h } = item;
		const contexts: AreaWidget[] = [{ ...item, whenBusy: true }];
		return { id: newId(), widget: AREA, x, y, w, h, contexts, givesSpace: true };
	})
});

/**
 * The widgets on one side of `area` that can fill it: together they are as long as that side, and
 * none sticks out. The left side goes first, then the right, the top and the bottom. Each comes
 * with its new rect.
 */
function fillers(items: (Rect & { id: string })[], area: Rect): Map<string, Rect> {
	const rows = (item: Rect) => item.y >= area.y && item.y + item.h <= area.y + area.h;
	const cols = (item: Rect) => item.x >= area.x && item.x + item.w <= area.x + area.w;
	const wide = (item: Rect) => ({ ...item, w: item.w + area.w });
	const high = (item: Rect) => ({ ...item, h: item.h + area.h });
	const sides: [(item: Rect) => boolean, (item: Rect) => Rect, 'w' | 'h'][] = [
		[(item) => rows(item) && item.x + item.w === area.x, wide, 'h'],
		[(item) => rows(item) && item.x === area.x + area.w, (i) => ({ ...wide(i), x: area.x }), 'h'],
		[(item) => cols(item) && item.y + item.h === area.y, high, 'w'],
		[(item) => cols(item) && item.y === area.y + area.h, (i) => ({ ...high(i), y: area.y }), 'w']
	];
	for (const [beside, grow, length] of sides) {
		const found = items.filter(beside);
		if (found.reduce((sum, item) => sum + item[length], 0) !== area[length]) continue;
		return new Map(
			found.map((item) => {
				const { x, y, w, h } = grow(item);
				return [item.id, { x, y, w, h }];
			})
		);
	}
	return new Map();
}

/**
 * The `items` of a page as they show while the areas `empty` (by id) have no widget. The widgets
 * beside an empty area that gives its space fill it. Without a fit, its cells stay empty.
 */
export function shareSpace(items: Placement[], empty: Set<string>): Placement[] {
	let shown = items;
	for (const area of items) {
		if (!area.givesSpace || !empty.has(area.id)) continue;
		const rects = fillers(
			shown.filter((item) => !empty.has(item.id)),
			area
		);
		if (rects.size) shown = shown.map((item) => ({ ...item, ...rects.get(item.id) }));
	}
	return shown;
}

/** The files of the programs that change an area of `pages`. */
export const areaPrograms = (pages: Page[]) =>
	pages.flatMap((page) =>
		page.items.flatMap((item) => (item.contexts ?? []).flatMap((c) => c.program?.file ?? []))
	);
