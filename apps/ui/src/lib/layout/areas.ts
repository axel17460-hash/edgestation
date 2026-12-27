import { newId, removeIn, updateIn } from '#lib/lists.ts';
import { findSpot } from './grid';
import type { AreaWidget, Page, Placement, Rect } from './types';

/** When a widget of an area shows. Empty for the rest of the time. */
export type AreaTime = Pick<AreaWidget, 'program' | 'whenBusy'>;

/** The widget id of a contextual area. No widget folder can have it, because of the `@`. */
export const AREA = '@contextual';

/** The size of a new area: the end of a page with the grid of a new Edge page. */
const SIZE = { w: 4, h: 2 };

/** True for the widget that an area shows the rest of the time. */
export const isUsual = (context: AreaWidget) =>
	!context.program && !context.whenBusy && !context.swipe;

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
 * Without a program of the area, it is the widget for the other times, or else the nearest one to
 * swipe to. A program whose widget is not picked yet changes nothing. An empty area shows none.
 */
export function shownIn(
	area: Placement,
	open: string[],
	idle: (id: string) => boolean
): Placement | undefined {
	const contexts = (area.contexts ?? []).filter((context) => context.widget);
	const busy = contexts.find((context) => context.whenBusy && !idle(context.id));
	if (busy) return busy;
	for (const file of open) {
		const context = contexts.find(({ program }) => program?.file === file);
		if (context) return context;
	}
	return contexts.find(isUsual) ?? beside(area, 'below')[0] ?? beside(area, 'above')[0];
}

/** The side of a widget where another one waits for a swipe. */
export type Side = 'above' | 'below';

/** The widgets on `side` of `item`, the nearest one first. */
export const beside = (item: Placement, side: Side): Placement[] => [
	...(item[side] ?? []),
	...(side === 'below' ? (item.contexts ?? []).filter((context) => context.swipe) : [])
];

const sameWidget = (a: Placement, b: Placement) =>
	a.widget === b.widget &&
	a.profile === b.profile &&
	JSON.stringify(a.settings ?? {}) === JSON.stringify(b.settings ?? {});

/**
 * The widgets that a swipe on `item` goes through, from top to bottom, while its place shows
 * `home`. An area can show a widget that is also above or below it. That one shows once only.
 */
export function stackOf(item: Placement, home: Placement | undefined): Placement[] {
	const others = (side: Side) =>
		beside(item, side).filter((other) => !home || !sameWidget(other, home));
	return [...others('above').reverse(), ...(home ? [home] : []), ...others('below')];
}

const editArea = (page: Page, id: string, fn: (contexts: AreaWidget[]) => AreaWidget[]): Page => ({
	...page,
	items: updateIn(page.items, id, (item) => ({ ...item, contexts: fn(item.contexts ?? []) }))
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

/** Adds `widget` on `side` of placement `id`, as the last one on that side. */
export const addBeside = (page: Page, id: string, side: Side, widget: string): Page => ({
	...page,
	items: updateIn(page.items, id, (item) => ({
		...item,
		[side]: [...(item[side] ?? []), areaWidget(widget, {})]
	}))
});

/** Removes widget `other` from above or below placement `id`. */
export const removeBeside = (page: Page, id: string, other: string): Page => ({
	...page,
	items: updateIn(page.items, id, (item) => ({
		...item,
		above: removeIn(item.above ?? [], other),
		below: removeIn(item.below ?? [], other),
		...(item.contexts && { contexts: removeIn(item.contexts, other) })
	}))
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
	items: updateIn(page.items, id, (item) => {
		if (isArea(item)) return item;
		const { above, below, ...widget } = item;
		const { x, y, w, h } = item;
		const contexts: AreaWidget[] = [{ ...widget, whenBusy: true }];
		return {
			...{ id: newId(), widget: AREA, x, y, w, h, contexts, givesSpace: true },
			...(above && { above }),
			...(below && { below })
		};
	})
});

/** Moves what the user set by hand for placement `from` to placement `to`. */
function moveSpace(page: Page, from: string, to: string): Page {
	const { [from]: space, ...others } = page.spaces ?? {};
	return space ? { ...page, spaces: { ...others, [to]: space } } : page;
}

/**
 * Lets another widget show in the place of placement `id` while `program` runs. The user picks that
 * widget later. The place becomes an area with the id `areaId`, if it is none yet, and its widget
 * shows there the rest of the time. That one keeps its placement id, and so its settings and data.
 */
export function addProgram(
	page: Page,
	id: string,
	program: NonNullable<AreaWidget['program']>,
	areaId = newId()
): Page {
	const item = page.items.find((item) => item.id === id);
	if (!item) return page;
	if (isArea(item)) return setAreaWidget(page, id, '', { program });
	const { above, below, ...widget } = item;
	const { x, y, w, h } = item;
	const area: Placement = {
		...{ id: areaId, widget: AREA, x, y, w, h, contexts: [widget] },
		...(above && { above }),
		...(below && { below })
	};
	const items = page.items.map((other) => (other === item ? area : other));
	return setAreaWidget(moveSpace({ ...page, items }, id, areaId), areaId, '', { program });
}

/**
 * Makes area `id` a widget like the others again, if only the one for the rest of the time is
 * left. Another area stays as it is.
 */
export function withoutArea(page: Page, id: string): Page {
	const area = page.items.find((item) => item.id === id);
	const only = area?.contexts?.length === 1 ? area.contexts[0] : undefined;
	if (!area || !only?.widget || !isUsual(only)) return page;
	const { x, y, w, h, above, below } = area;
	const widget: Placement = {
		...{ ...only, x, y, w, h },
		...(above && { above }),
		...(below && { below })
	};
	const items = page.items.map((item) => (item === area ? widget : item));
	return moveSpace({ ...page, items }, id, only.id);
}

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
