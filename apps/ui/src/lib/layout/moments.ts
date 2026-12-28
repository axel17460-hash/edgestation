import type { WidgetManifest } from '#lib/widgets/types.ts';
import { remove } from './arrange';
import type { Page, PageProgram, Placement } from './types';

/**
 * What goes on, and the pages that belong to it. A program is a moment while it is open. A widget
 * is a moment while it has something to show, such as a call or a video.
 */

export type Manifests = ReadonlyMap<string, Partial<WidgetManifest>>;

/** The names of moments in lists and in the settings. */
export const programKey = (file: string) => `program:${file}`;
export const widgetKey = (widget: string) => `widget:${widget}`;

/** True if the widget has something to show only while music or a video plays. */
export const isMusic = (manifest: Partial<WidgetManifest> = {}) => manifest.adapt?.live === 'media';

/** True if the widget tells when it has something to show. Then it can bring a page. */
export const tells = (manifest: Partial<WidgetManifest> = {}) =>
	!!manifest.idle || !!manifest.adapt?.arrives || isMusic(manifest);

/** A short name for the moment, such as `Call`. */
export const momentName = (widget: string, manifests: Manifests) =>
	manifests.get(widget)?.adapt?.name ?? manifests.get(widget)?.name ?? widget;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The moment after `while`, such as `a video plays`. */
export const momentClause = (widget: string, manifests: Manifests) =>
	manifests.get(widget)?.adapt?.when ??
	`${manifests.get(widget)?.name ?? widget} has something to show`;
/** Tells that the moment goes on, such as `A video plays`. */
export const momentText = (widget: string, manifests: Manifests) =>
	capital(momentClause(widget, manifests));

type Links = Pick<Page, 'programs' | 'moments'>;

/** True if something brings the page. The other pages show the rest of the time. */
export const isLinked = ({ programs, moments }: Links) => !!programs?.length || !!moments?.length;

const and = new Intl.ListFormat('en', { type: 'conjunction' });
const or = new Intl.ListFormat('en', { type: 'disjunction' });

/** What brings the page, such as `WoW or Deadlock, with Video`. Empty if nothing does. */
export function linksText({ programs = [], moments = [] }: Links, manifests: Manifests) {
	const names = or.format(programs.map(({ name }) => name));
	const things = moments.map((widget) => momentName(widget, manifests));
	if (programs.length > 1 && things.length) return `${names}, with ${and.format(things)}`;
	return and.format([...(names ? [names] : []), ...things]);
}

/** The name of a new page for these links, such as `Notepad + Video`. */
export const linksName = ({ programs = [], moments = [] }: Links, manifests: Manifests) =>
	[
		...programs.map(({ name }) => name),
		...moments.map((widget) => momentName(widget, manifests))
	].join(' + ');

/** The page of `pages` for what goes on now: `on` has the keys, the last one that started first. */
export function pick(pages: Page[], on: readonly string[]): Page | undefined {
	let best: Page | undefined;
	let most = 0;
	let latest = Infinity;
	for (const page of pages) {
		if (!isLinked(page)) continue;
		const at = (keys: string[]) => keys.map((key) => on.indexOf(key)).filter((i) => i >= 0);
		const programs = at((page.programs ?? []).map(({ file }) => programKey(file)));
		const moments = at((page.moments ?? []).map(widgetKey));
		if (page.programs?.length && !programs.length) continue;
		if (moments.length < (page.moments?.length ?? 0)) continue;
		// The page for the most of what goes on wins. Between two, the last thing that started.
		const count = moments.length + (programs.length ? 1 : 0);
		const newest = Math.min(...programs, ...moments);
		if (count < most || (count === most && newest >= latest)) continue;
		[best, most, latest] = [page, count, newest];
	}
	return best;
}

const sameMoments = (a: Links, b: Links) =>
	[...(a.moments ?? [])].sort().join() === [...(b.moments ?? [])].sort().join();

/**
 * Gives page `id` its links alone. A program brings one page at most for the same moments, so it
 * leaves the other pages. The page also gets lists of its own, so that no upgrade links it again.
 */
export function claim(pages: Page[], id: string): Page[] {
	const mine = pages.find((page) => page.id === id);
	if (!mine) return pages;
	const files = new Set(mine.programs?.map(({ file }) => file));
	return pages.map((page) => {
		if (page === mine)
			return { ...page, programs: page.programs ?? [], moments: page.moments ?? [] };
		if (!isLinked(page) || !sameMoments(page, mine)) return page;
		if (!files.size) return page.programs?.length ? page : { ...page, moments: [] };
		if (!page.programs?.some(({ file }) => files.has(file))) return page;
		const programs = page.programs.filter(({ file }) => !files.has(file));
		return { ...page, programs, ...(!programs.length && { moments: [] }) };
	});
}

/** The files of the programs that bring one of `pages`. */
export const linkedPrograms = (pages: Page[]) =>
	new Set(pages.flatMap(({ programs }) => (programs ?? []).map(({ file }) => file)));

/** The widgets that bring one of `pages`. */
export const linkedWidgets = (pages: Page[]) =>
	new Set(pages.flatMap(({ moments }) => moments ?? []));

/** True if the placement shows only while its widget has something to show. */
export function comesAndGoes(item: Placement, manifests: Manifests): boolean {
	const manifest = manifests.get(item.widget);
	return tells(manifest) && (item.comesAndGoes ?? !!manifest?.adapt?.comesAndGoes);
}

/** The widgets that show only while they have something to show, on one of `pages`. */
export const comingWidgets = (pages: Page[], manifests: Manifests) =>
	new Set(
		pages.flatMap(({ items }) =>
			items.filter((item) => comesAndGoes(item, manifests)).map(({ widget }) => widget)
		)
	);

/** The page as it shows now: without the widgets that wait for something to show. */
export function present(page: Page, on: readonly string[], manifests: Manifests): Page {
	const gone = page.items.filter(
		(item) => comesAndGoes(item, manifests) && !on.includes(widgetKey(item.widget))
	);
	if (!gone.length) return page;
	return { ...page, items: gone.reduce((items, { id }) => remove(page, items, id), page.items) };
}

export const toggleProgram = (programs: PageProgram[] = [], { file, name }: PageProgram) =>
	programs.some((program) => program.file === file)
		? programs.filter((program) => program.file !== file)
		: [...programs, { file, name }];

/** Lets widget `id` come and go with what it shows, or stay. */
export const toggleComing = (items: Placement[], id: string, manifests: Manifests): Placement[] =>
	items.map((item) =>
		item.id === id ? { ...item, comesAndGoes: !comesAndGoes(item, manifests) } : item
	);

export const toggleMoment = (moments: string[] = [], widget: string) =>
	moments.includes(widget) ? moments.filter((id) => id !== widget) : [...moments, widget];
