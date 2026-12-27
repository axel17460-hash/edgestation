import { guestId, guestsOf, pageAdapts } from './adapt';
import { isArea, isUsual } from './areas';
import { replacedBy, tells, type ManifestsById, type PageView } from './plan';
import type { Page, Placement } from './types';

/** Tells in words why a page shows what it shows. */

type Name = (widget: string) => string;

/** What goes on while widget `id` has something to show, such as `Discord call`. */
export const whenOf = (manifests: ManifestsById, id: string, name: Name) =>
	manifests.get(id)?.adapt?.when ?? name(id);

/** All programs that change a part of `page`, by file. */
export const programsOf = (page: Page) =>
	new Map(
		page.items
			.flatMap((item) => (item.contexts ?? []).flatMap(({ program }) => program ?? []))
			.map((program) => [program.file, program.name])
	);

/** The ids of the widgets whose news change `page`. */
export function tellersOf(page: Page, manifests: ManifestsById): string[] {
	const adapts = pageAdapts(page);
	const own = page.items.flatMap((item) => (isArea(item) ? (item.contexts ?? []) : [item]));
	const all = adapts
		? [...own, ...guestsOf(page, [...manifests.values()])]
		: own.filter((item) => 'whenBusy' in item && item.whenBusy);
	return [...new Set(all.map(({ widget }) => widget))].filter((id) => tells(manifests, id));
}

/** The name of a place on the page, and what else it can show. */
export function placeLabel(
	item: Placement,
	name: Name
): { widget: string; name: string; note?: string } {
	if (!isArea(item)) return { widget: item.widget, name: name(item.widget) };
	const contexts = (item.contexts ?? []).filter(({ widget }) => widget);
	const main = contexts.find(isUsual) ?? contexts[0];
	if (!main) return { widget: item.widget, name: 'No widget yet' };
	const others = contexts
		.filter((context) => context !== main && !context.swipe)
		.map(({ widget, program }) => name(widget) + (program ? ` with ${program.name}` : ''));
	const note = others.length
		? `or ${others.join(', ')}`
		: main.program
			? `with ${main.program.name}`
			: undefined;
	return { widget: main.widget, name: name(main.widget), note };
}

/** Why the place `item` of `page` looks as it does in `view`. */
export function whyOf(
	page: Page,
	item: Placement,
	view: PageView,
	manifests: ManifestsById,
	name: Name
): string {
	const rect = view.places[item.id];
	const widget = view.widgets[item.id];
	const when = (id: string) => {
		const text = manifests.get(id)?.adapt?.when;
		return text ? ` (${text})` : '';
	};
	const keeps = page.spaces?.[item.id] === 'keep';
	if (page.spaces?.[item.id] === 'never') return 'You set it to never come to this page.';
	if (!widget) return 'Nothing to show here now.';
	if (!rect) {
		const guests = guestsOf(page, [...manifests.values()]);
		const guest = guests.find(
			(guest) =>
				view.places[guest.id] &&
				replacedBy(page, guest, manifests, ({ id }) =>
					view.widgets[id] ? { ...item, id, widget: view.widgets[id] } : undefined
				)?.id === item.id
		);
		if (guest) return `${name(guest.widget)} took its place${when(guest.widget)}.`;
		if (tells(manifests, widget) && !view.news.includes(widget)) {
			return `Comes when it has something to show${when(widget)}.`;
		}
		return 'No room now. The widgets with something going on come first.';
	}
	const context = item.contexts?.find((c) => c.program && c.widget === widget);
	const program =
		context?.program && view.programs.includes(context.program.file) ? context.program : undefined;
	if (program) {
		const usual = item.contexts?.find((c) => isUsual(c) && c.widget);
		const rest = usual ? ` The rest of the time, this place has ${name(usual.widget)}.` : '';
		return `Here because ${program.name} is open.${rest}`;
	}
	if (keeps) return 'Here because you set it to Always there.';
	if (view.news.includes(widget)) return `Here because it has something to show${when(widget)}.`;
	if (view.idle.includes(widget) && pageAdapts(page)) {
		return 'It has nothing more to show, so it leaves soon.';
	}
	const size = rect.w * rect.h - item.w * item.h;
	if (size < 0) return 'Smaller than in your layout, to make room for what goes on.';
	if (size > 0) return 'Larger than in your layout, because there is room.';
	return 'As in your layout.';
}

const listed = (names: string[]) =>
	names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];

/** Why `view` is not the layout that the user made. Not set while it is the same. */
export function changeOf(
	page: Page,
	view: PageView,
	manifests: ManifestsById,
	name: Name
): string | undefined {
	const moved = page.items.some(({ id, x, y, w, h }) => {
		const rect = view.places[id];
		return !rect || rect.x !== x || rect.y !== y || rect.w !== w || rect.h !== h;
	});
	if (!moved) return;
	const came = Object.keys(view.places).filter((id) => !page.items.some((item) => item.id === id));
	if (came.length) {
		return `The Edge looks different right now, to make room for ${listed(came.map((id) => name(view.widgets[id])))}.`;
	}
	const quiet = page.items
		.filter(({ id }) => !view.places[id] && view.widgets[id])
		.map(({ id }) => view.widgets[id])
		.filter((id) => tells(manifests, id) && !view.news.includes(id));
	if (quiet.length) {
		const have = quiet.length > 1 ? 'have' : 'has';
		return `The Edge looks different right now: ${listed(quiet.map(name))} ${have} nothing to show, so the others use the room.`;
	}
	return 'The Edge looks different right now, to make room for what goes on.';
}

export const isGuest = (page: Page, item: Placement) => item.id === guestId(page, item.widget);
