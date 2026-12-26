import { newId } from '#lib/lists.ts';
import { findSpot } from './grid';
import type { AreaWidget, Page, Placement } from './types';

/** The widget id of a contextual area. No widget folder can have it, because of the `@`. */
export const AREA = '@contextual';

/** The size of a new area: the end of a page with the grid of a new Edge page. */
const SIZE = { w: 4, h: 2 };

export const isArea = (item: Placement) => item.widget === AREA;

const areaWidget = (widget: string, program?: AreaWidget['program']): AreaWidget => ({
	id: newId(),
	widget,
	x: 0,
	y: 0,
	w: 1,
	h: 1,
	...(program && { program })
});

/** A new area at the spot that suits its size best, without widgets. */
export const newArea = (page: Page): Placement => ({
	id: newId(),
	widget: AREA,
	...findSpot(page, page.items, SIZE.w, SIZE.h),
	contexts: []
});

/**
 * The widget that `area` shows while the programs `open` run, the last used one first. Without a
 * program of the area, it is the widget for the other times. A program whose widget is not picked
 * yet changes nothing. An empty area shows none.
 */
export function shownIn(area: Placement, open: string[]): AreaWidget | undefined {
	const contexts = (area.contexts ?? []).filter((context) => context.widget);
	for (const file of open) {
		const context = contexts.find(({ program }) => program?.file === file);
		if (context) return context;
	}
	return contexts.find((context) => !context.program);
}

const editArea = (page: Page, id: string, fn: (contexts: AreaWidget[]) => AreaWidget[]): Page => ({
	...page,
	items: page.items.map((item) =>
		item.id === id ? { ...item, contexts: fn(item.contexts ?? []) } : item
	)
});

/**
 * Sets the widget that area `id` shows while program `program` runs, or at the other times without
 * a program. An empty widget id is one to pick later. A new widget gets a new placement id, so it starts
 * with its default settings.
 */
export const setAreaWidget = (
	page: Page,
	id: string,
	widget: string,
	program?: AreaWidget['program']
) =>
	editArea(page, id, (contexts) => {
		const same = (context: AreaWidget) => context.program?.file === program?.file;
		const old = contexts.find(same);
		if (!old) return [...contexts, areaWidget(widget, program)];
		if (old.widget === widget) return contexts;
		return contexts.map((context) => (same(context) ? areaWidget(widget, program) : context));
	});

/** Removes widget `context` from area `id`, with its program. */
export const removeFromArea = (page: Page, id: string, context: string) =>
	editArea(page, id, (contexts) => contexts.filter((c) => c.id !== context));

/** The files of the programs that change an area of `pages`. */
export const areaPrograms = (pages: Page[]) =>
	pages.flatMap((page) =>
		page.items.flatMap((item) => (item.contexts ?? []).flatMap((c) => c.program?.file ?? []))
	);
