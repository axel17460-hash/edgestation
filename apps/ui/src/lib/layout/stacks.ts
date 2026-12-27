import { newId, removeIn, updateIn } from '#lib/lists.ts';
import type { Page, Placement } from './types';

/** The side of a widget where another one waits for a swipe. */
export type Side = 'above' | 'below';

/** The widgets on `side` of `item`, the nearest one first. */
export const beside = (item: Placement, side: Side): Placement[] => item[side] ?? [];

/** The widgets that a swipe on `item` goes through, from top to bottom. */
export const stackOf = (item: Placement): Placement[] => [
	...beside(item, 'above').toReversed(),
	item,
	...beside(item, 'below')
];

/** Adds `widget` on `side` of placement `id`, as the last one on that side. */
export const addBeside = (page: Page, id: string, side: Side, widget: string): Page => ({
	...page,
	items: updateIn(page.items, id, (item) => ({
		...item,
		[side]: [...beside(item, side), { id: newId(), widget, x: 0, y: 0, w: 1, h: 1 }]
	}))
});

/** Removes widget `other` from above or below placement `id`. */
export const removeBeside = (page: Page, id: string, other: string): Page => ({
	...page,
	items: updateIn(page.items, id, (item) => ({
		...item,
		above: removeIn(beside(item, 'above'), other),
		below: removeIn(beside(item, 'below'), other)
	}))
});
