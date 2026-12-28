import { removeIn } from '#lib/lists.ts';
import { watcherId } from './swaps';
import type { Moment, Page, Placement, Swap } from './types';

/**
 * Pages from before 0.14 can have contextual areas: placements that hold one widget for each
 * program, and one for the rest of the time. Each program is a swap now.
 */
const AREA = '@contextual';

interface OldWidget extends Placement {
	program?: Extract<Moment, { program: unknown }>['program'];
	/** It showed while it had something to show. */
	whenBusy?: true;
	/** It waited for a swipe up. */
	swipe?: true;
}
type OldItem = Placement & { contexts?: OldWidget[]; givesSpace?: boolean };
type OldPage = Omit<Page, 'items'> & { items: OldItem[]; adapts?: boolean; spaces?: unknown };

function upgradePage(old: OldPage): Page {
	const { adapts: _, spaces: __, ...page } = old;
	if (!page.items.some(({ widget }) => widget === AREA)) return page;
	const swaps: Swap[] = [];
	const items = page.items.flatMap((area): Placement[] => {
		if (area.widget !== AREA) return [area];
		const { x, y, w, h, above, below } = area;
		const all = (area.contexts ?? []).filter(({ widget }) => widget);
		const clean = ({ program: _, whenBusy: __, swipe: ___, ...widget }: OldWidget) => widget;
		const usual = all.find(({ program, whenBusy, swipe }) => !program && !whenBusy && !swipe);
		for (const context of all) {
			const { id, widget, program, whenBusy } = context;
			if (!program && !whenBusy) continue;
			swaps.push({
				// The same id in all windows, because each one upgrades the pages on its own.
				id: `swap-${id}`,
				when: program ? { program } : { widget },
				takes: usual ? [usual.id] : [],
				puts: [{ ...clean(context), ...(!program && { id: watcherId(page, widget) }), x, y, w, h }]
			});
		}
		const swiped = all.filter(({ swipe }) => swipe).map(clean);
		const next = [...(below ?? []), ...swiped];
		// Without a widget for the rest of the time, the nearest one to swipe to showed.
		const main = usual ? clean(usual) : (next[0] ?? above?.[0]);
		if (!main) return [];
		const rest = {
			above: (above ?? []).filter(({ id }) => id !== main.id),
			below: removeIn(next, main.id)
		};
		return [
			{
				...{ ...main, x, y, w, h },
				...(rest.above.length && { above: rest.above }),
				...(rest.below.length && { below: rest.below })
			}
		];
	});
	return { ...page, items, swaps: [...(page.swaps ?? []), ...swaps] };
}

/** Brings pages that an older version saved to the form of this version. */
export const upgradePages = (pages: Page[]): Page[] => pages.map(upgradePage);
