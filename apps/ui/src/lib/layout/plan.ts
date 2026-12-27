import { adapt, guestsOf, pageAdapts, traitsOf, type Unit } from './adapt';
import { isArea, shareSpace, shownIn } from './areas';
import type { AreaWidget, GridSize, Page, Placement, Rect } from './types';
import type { WidgetManifest } from '#lib/widgets/types.ts';

/**
 * What a page shows for what goes on. The Edge uses it for what really goes on, and Settings for
 * what the user asks about ("what if"), so both always give the same page.
 */

export type ManifestsById = ReadonlyMap<string, Partial<WidgetManifest>>;

/** The space around and between the widgets of a page, as `p-3` and `gap-3` in `GridPage`. */
const GAP = 12;

/** The number of columns that a picture as high as the page fills, on a screen of `w` × `h` px. */
export function pictureCols(page: GridSize, ratio: number, w: number, h: number) {
	const col = (w - GAP) / page.cols;
	return Math.min(page.cols, Math.max(1, Math.round(((h - 2 * GAP) * ratio + GAP) / col)));
}

export interface Happening {
	/** The widget that `item` shows now. For an area it depends on the programs. */
	widgetOf(item: Placement): Placement | undefined;
	/** True if a widget has news, false if it has nothing to show. Not set if it never tells. */
	news(shown: Placement): boolean | undefined;
	/** The ids of the widgets that take part, as `wanted` gives them. */
	live: ReadonlySet<string>;
	/** When each widget had news or was touched, by id. The latest goes first. */
	ranks: ReadonlyMap<string, number>;
}

/** The ids of the widgets of `page` that have something to show, or that the user keeps there. */
export function wanted(
	page: Page,
	guests: Placement[],
	{ widgetOf, news }: Pick<Happening, 'widgetOf' | 'news'>
): Set<string> {
	const own = page.items.filter((item) => {
		const shown = widgetOf(item);
		return shown && (page.spaces?.[item.id] === 'keep' || news(shown) !== false);
	});
	return new Set([...own, ...guests.filter(news)].map(({ id }) => id));
}

/** The widget of `page` that `guest` stands in for, if any. */
export const replacedBy = (
	page: Page,
	guest: Placement,
	manifests: ManifestsById,
	widgetOf: Happening['widgetOf']
) =>
	page.items.find((item) => {
		const shown = widgetOf(item);
		return shown && manifests.get(guest.widget)?.adapt?.replaces?.includes(shown.widget);
	});

/**
 * The areas of a page that adapts with no widget to show, by id. An area whose widget has news
 * waits for `live`.
 */
const emptyAreas = (page: Page, { widgetOf, news, live }: Happening) =>
	new Set(
		page.items
			.filter(isArea)
			.filter((area) => {
				const shown = widgetOf(area);
				return !shown || (!live.has(area.id) && news(shown));
			})
			.map(({ id }) => id)
	);

/**
 * The places of the widgets of a page that adapts, by id. A widget without a place does not show.
 */
export function placesOf(
	page: Page,
	guests: Placement[],
	manifests: ManifestsById,
	happening: Happening,
	colsFor: (ratio: number) => number
): Map<string, Rect> {
	const { widgetOf, news, live, ranks } = happening;
	const empty = emptyAreas(page, happening);
	const came = guests.filter(({ id }) => live.has(id));
	const replaced = (guest: Placement) => replacedBy(page, guest, manifests, widgetOf);
	const away = new Set(came.map((guest) => replaced(guest)?.id));
	const units = [...page.items, ...guests]
		.filter(({ id }) => live.has(id) && !away.has(id))
		.map((item): Unit => {
			const guest = came.includes(item);
			const shown = widgetOf(item) ?? item;
			const place = (guest && replaced(item)) || item;
			// The widget of the program in use is in use too.
			const inUse = shown !== item && !!(shown as AreaWidget).program;
			return {
				...traitsOf(manifests.get(shown.widget)),
				id: item.id,
				...{ x: place.x, y: place.y, w: place.w, h: place.h },
				// One that has no more news is still here for a while, and does not shrink first.
				live: news(shown) !== undefined,
				rank: inUse ? Infinity : (ranks.get(item.id) ?? 0),
				space: page.spaces?.[item.id],
				guest: guest ? (place === item ? 'alone' : { for: place.id }) : undefined
			};
		});
	const items = shareSpace(page.items, empty).filter(({ id }) => !empty.has(id));
	return adapt(page, items, units, colsFor);
}

/** What a page shows: the place and the widget of each item that shows, by item id. */
export interface PageView {
	places: Record<string, Rect>;
	/** The id of the widget in each place, for example the one of the program in an area. */
	widgets: Record<string, string>;
	/** The widgets that have news, and those that have nothing to show. */
	news: string[];
	idle: string[];
	/** The files of the open programs that change the page, the last used one first. */
	programs: string[];
	/** When each item had news or was touched. */
	ranks: Record<string, number>;
}

const rectOf = ({ x, y, w, h }: Rect): Rect => ({ x, y, w, h });

/** Puts what a page shows in a form that can go from the Edge window to Settings. */
export function viewOf(
	page: Page,
	guests: Placement[],
	places: ReadonlyMap<string, Rect> | undefined,
	{ widgetOf, news, ranks }: Pick<Happening, 'widgetOf' | 'news' | 'ranks'>,
	programs: string[]
): PageView {
	const view: PageView = {
		...{ places: {}, widgets: {}, news: [], idle: [], programs },
		ranks: Object.fromEntries(ranks)
	};
	const empty = new Set(page.items.filter((item) => !widgetOf(item)).map(({ id }) => id));
	const own = places ? page.items : shareSpace(page.items, empty);
	for (const item of [...own, ...guests]) {
		const shown = widgetOf(item);
		if (!shown) continue;
		view.widgets[item.id] = shown.widget;
		const told = news(shown);
		if (told !== undefined) view[told ? 'news' : 'idle'].push(shown.widget);
		const rect = places ? places.get(item.id) : guests.includes(item) ? undefined : item;
		if (rect) view.places[item.id] = rectOf(rect);
	}
	return view;
}

/** True if widget `id` tells when it has something to show. */
export function tells(manifests: ManifestsById, id: string) {
	const { idle, adapt } = manifests.get(id) ?? {};
	return !!idle || !!adapt?.arrives || adapt?.live === 'media';
}

/** What the user asks about: the open programs, the last used one first, and who has news. */
export interface WhatIf {
	programs: string[];
	/** The ids of the widgets that have something to show. The others that tell have nothing. */
	news: ReadonlySet<string>;
	ranks?: Record<string, number>;
}

/** What `page` would show if the things in `what` went on. */
export function simulate(
	page: Page,
	manifests: ManifestsById,
	what: WhatIf,
	colsFor: (ratio: number) => number
): PageView {
	const news = ({ widget }: Placement) =>
		tells(manifests, widget) ? what.news.has(widget) : undefined;
	const byId = new Map(page.items.flatMap((item) => item.contexts ?? []).map((c) => [c.id, c]));
	const idle = (id: string) => news(byId.get(id)!) === false;
	const widgetOf = (item: Placement) => (isArea(item) ? shownIn(item, what.programs, idle) : item);
	const adapts = pageAdapts(page);
	const guests = adapts ? guestsOf(page, [...manifests.values()]) : [];
	const live = adapts ? wanted(page, guests, { widgetOf, news }) : new Set<string>();
	// What has news now came last.
	const ranks = new Map(Object.entries(what.ranks ?? {}));
	for (const item of [...page.items, ...guests]) {
		const shown = widgetOf(item);
		if (shown && news(shown)) ranks.set(item.id, Number.MAX_SAFE_INTEGER);
	}
	const happening = { widgetOf, news, live, ranks };
	const places = adapts ? placesOf(page, guests, manifests, happening, colsFor) : undefined;
	return viewOf(page, guests, places, { widgetOf, news, ranks: new Map() }, what.programs);
}
