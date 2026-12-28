import { removeIn } from '#lib/lists.ts';
import type { Page, PageProgram, Placement, Rect } from './types';

/**
 * Brings pages that an older version saved to the form of this version. Each window does it on its
 * own, so the ids of new pages and widgets must be the same each time.
 *
 * Pages from before 0.14 could change in a part while something went on:
 * - a contextual area held one widget for each program, and one for the rest of the time,
 * - a swap took some widgets of the page away and put others in their space.
 * Each of these is a page of its own now, linked to the same program or widget.
 */
const AREA = '@contextual';
/** The page that holds the floating video belongs to the video, unless the user says otherwise. */
const VIDEO = 'floating-video';

interface OldWidget extends Placement {
	program?: PageProgram;
	/** It showed while it had something to show. */
	whenBusy?: true;
	/** It waited for a swipe up. */
	swipe?: true;
}
interface OldSwap {
	id: string;
	when: { program: PageProgram } | { widget: string };
	/** The ids of the widgets that left. */
	takes: string[];
	puts: Placement[];
}
type OldItem = Placement & { contexts?: OldWidget[]; givesSpace?: boolean };
type OldPage = Omit<Page, 'items'> & {
	items: OldItem[];
	swaps?: OldSwap[];
	adapts?: boolean;
	spaces?: unknown;
};

const link = ({ file, name }: PageProgram): PageProgram => ({ file, name });
const overlap = (a: Rect, b: Rect) =>
	a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The areas of a page as widgets, and a swap for each of their other widgets. */
function openAreas(old: OldItem[]) {
	const swaps: OldSwap[] = [];
	const items = old.flatMap((area): Placement[] => {
		if (area.widget !== AREA) return [area];
		const { x, y, w, h, above, below } = area;
		const place = { x, y, w, h };
		const all = (area.contexts ?? []).filter(({ widget }) => widget);
		const clean = ({ program: _, whenBusy: __, swipe: ___, ...widget }: OldWidget) => widget;
		const usual = all.find(({ program, whenBusy, swipe }) => !program && !whenBusy && !swipe);
		for (const context of all) {
			const { id, widget, program, whenBusy } = context;
			if (!program && !whenBusy) continue;
			swaps.push({
				id,
				when: program ? { program } : { widget },
				takes: usual ? [usual.id] : [],
				puts: [{ ...clean(context), ...place }]
			});
		}
		const next = [...(below ?? []), ...all.filter(({ swipe }) => swipe).map(clean)];
		// Without a widget for the rest of the time, the nearest one to swipe to showed.
		const main = usual ? clean(usual) : (next[0] ?? above?.[0]);
		if (!main) return [];
		const rest = {
			above: (above ?? []).filter(({ id }) => id !== main.id),
			below: removeIn(next, main.id)
		};
		return [
			{
				...{ ...main, ...place },
				...(rest.above.length && { above: rest.above }),
				...(rest.below.length && { below: rest.below })
			}
		];
	});
	return { items, swaps };
}

/** Copies a placement with an id that belongs to the page `page`. */
const copyFor = (page: string, item: Placement): Placement => ({
	...item,
	id: `${page}-${item.id}`,
	...(item.above && { above: item.above.map((other) => copyFor(page, other)) }),
	...(item.below && { below: item.below.map((other) => copyFor(page, other)) })
});

function upgradePage(old: OldPage): Page[] {
	const { adapts: _, spaces: __, swaps = [], items: saved, ...rest } = old;
	const programs = rest.programs?.map(link);
	const areas = openAreas(saved);
	const page: Page = { ...rest, items: areas.items, ...(programs && { programs }) };
	const pages = [...swaps, ...areas.swaps].map(({ id, when, takes, puts }): Page => {
		const own = `${page.id}-${id}`;
		// What the swap covered did not show then.
		const stays = page.items.filter(
			(item) =>
				!takes.includes(item.id) && !puts.some((put) => put.id === item.id || overlap(put, item))
		);
		return {
			id: own,
			name:
				'program' in when ? when.program.name : when.widget === VIDEO ? 'Video' : `${page.name} 2`,
			cols: page.cols,
			rows: page.rows,
			items: [...stays, ...puts].map((item) => copyFor(own, item)),
			programs: 'program' in when ? [link(when.program)] : [],
			moments: 'widget' in when ? [when.widget] : []
		};
	});
	return [page, ...pages];
}

/** Links the first page with a place for the video to it, if no page has a link to it yet. */
function linkVideo(pages: Page[]): Page[] {
	if (pages.length < 2 || pages.some(({ moments }) => moments?.includes(VIDEO))) return pages;
	const page = pages.find(
		({ items, programs, moments }, i) =>
			i > 0 && !programs && !moments && items.some(({ widget }) => widget === VIDEO)
	);
	return page ? pages.map((p) => (p === page ? { ...p, moments: [VIDEO] } : p)) : pages;
}

/** The ids of the copies that the upgrade made in `pages`, by the id of the first one. */
export const copiesIn = (pages: Page[]) =>
	pages.flatMap((page) =>
		page.items
			.flatMap((item) => [item, ...(item.above ?? []), ...(item.below ?? [])])
			.filter(({ id }) => id.startsWith(`${page.id}-`))
			.map(({ id }) => [id.slice(page.id.length + 1), id] as const)
	);

export const upgradePages = (pages: Page[]): Page[] => linkVideo(pages.flatMap(upgradePage));
