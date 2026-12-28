import { newId, updateIn } from '#lib/lists.ts';
import {
	arrange,
	isSmall,
	likes,
	newPut,
	saveSwap,
	show,
	type Manifests
} from '#lib/layout/swaps.ts';
import type { Moment, Page, Placement, Rect, Swap } from '#lib/layout/types.ts';

/** A widget that can come in: a new one, or one of the page that leaves its place. */
export interface Choice {
	/** The placement id of a widget of the page, else the widget id. */
	key: string;
	widget: string;
	on: boolean;
}

/** One widget in the picture of a draft. */
export interface Shown {
	id: string;
	widget: string;
	rect: Rect;
	/** True for a widget that comes in. */
	comes: boolean;
	/** True for a widget that the user chose to leave. */
	chosen: boolean;
	/** True if it has less room than it needs. */
	small: boolean;
}

export interface DraftSource {
	pages: () => Page[];
	/** The page that the draft is for. */
	page: () => Page;
	manifests: () => Manifests;
	name: (widget: string) => string;
}

/**
 * A swap that the user makes, step by step: which widgets leave, when, and which ones come in. The
 * new widgets share the free space at once. Nothing is saved until `saved`.
 */
export class SwapDraft {
	readonly id: string;
	/** True for a swap that is on the page already. */
	readonly old: boolean;
	when = $state.raw<Moment>();
	/** The placement ids of the widgets that leave. */
	takes = $state.raw<string[]>([]);
	/** The widgets that come in. Their rects count only while they have a place. */
	#picks = $state.raw<Placement[]>([]);
	/** The places of the widgets that come in, by placement id. */
	#rects = $state.raw<ReadonlyMap<string, Rect>>(new Map());
	/** True after the user picked the widgets that come in. Then a new moment does not change them. */
	#picked = false;
	#source: DraftSource;

	constructor(source: DraftSource, from: Swap | { when?: Moment } = {}) {
		this.#source = source;
		this.old = 'id' in from;
		this.id = 'id' in from ? from.id : newId();
		if ('id' in from) {
			this.when = from.when;
			this.takes = from.takes;
			this.#picks = from.puts;
			this.#rects = new Map(from.puts.map(({ id, x, y, w, h }) => [id, { x, y, w, h }]));
			this.#picked = true;
		} else if (from.when) this.setWhen(from.when);
	}

	get #page() {
		return this.#source.page();
	}

	/** Lets a widget of the page leave, or stay. */
	toggle(id: string) {
		if (this.takes.includes(id)) {
			this.takes = this.takes.filter((other) => other !== id);
			// It is in its own place again.
			this.#picks = this.#picks.filter((pick) => pick.id !== id);
		} else this.takes = [...this.takes, id];
		this.#arrange();
	}

	setWhen(when: Moment) {
		this.when = when;
		// The widget that tells about it is most likely the one to show.
		if (!this.#picked) this.#picks = 'widget' in when ? [this.#placement(when.widget)] : [];
		this.#arrange();
	}

	/** Lets a widget come in, or not. `key` is the one of a `Choice`. */
	pick(key: string) {
		this.#picked = true;
		const on = this.#picks.find((pick) => this.#keyOf(pick) === key);
		this.#picks = on
			? this.#picks.filter((pick) => pick !== on)
			: [...this.#picks, this.#placement(key)];
		this.#arrange();
	}

	#keyOf = ({ id, widget }: Placement) =>
		this.#page.items.some((item) => item.id === id) ? id : widget;

	/** The placement for a choice. A widget of the page that leaves can come back in another place. */
	#placement(key: string): Placement {
		const own =
			this.#page.items.find(({ id }) => id === key) ??
			this.#page.items.find(({ id, widget }) => widget === key && this.takes.includes(id));
		if (own) {
			const { id, widget, x, y, w, h } = own;
			return { id, widget, x, y, w, h };
		}
		return newPut(this.#source.pages(), this.#page, key, this.#source.manifests());
	}

	#arrange() {
		const manifests = this.#source.manifests();
		this.#rects = arrange(
			this.#page,
			this.takes,
			this.#picks.map(({ id, widget }) => ({ id, cols: likes(this.#page, manifests.get(widget)) }))
		);
	}

	/** The widgets that can come in: the likely ones first, then by name. */
	readonly choices = $derived.by((): Choice[] => {
		const page = this.#page;
		const manifests = this.#source.manifests();
		const staying = page.items.filter(({ id }) => !this.takes.includes(id));
		const picked = new Set(this.#picks.map(this.#keyOf));
		const used = new Set(
			this.#source
				.pages()
				.flatMap((p) => [...p.items, ...(p.swaps ?? []).flatMap(({ puts }) => puts)])
				.map(({ widget }) => widget)
		);
		const leaving = page.items.filter(({ id }) => this.takes.includes(id));
		const own = new Set(leaving.map(({ widget }) => widget));
		const others = [...manifests.keys()].filter(
			(id) => !own.has(id) && (picked.has(id) || !staying.some(({ widget }) => widget === id))
		);
		const usual = this.when && 'widget' in this.when ? this.when.widget : undefined;
		const rank = ({ key, widget }: Choice) =>
			widget === usual
				? 0
				: key !== widget
					? 2
					: used.has(widget) || manifests.get(widget)?.adapt?.arrives
						? 1
						: 3;
		return [
			...leaving.map(({ id, widget }) => ({ key: id, widget, on: picked.has(id) })),
			...others.map((id) => ({ key: id, widget: id, on: picked.has(id) }))
		].sort(
			(a, b) =>
				rank(a) - rank(b) || this.#source.name(a.widget).localeCompare(this.#source.name(b.widget))
		);
	});

	/** The widgets that come in and have a place. */
	readonly puts = $derived(
		this.#picks.flatMap((pick) => {
			const rect = this.#rects.get(pick.id);
			return rect ? [{ ...pick, ...rect }] : [];
		})
	);
	/** True if a widget that the user picked has no place. */
	readonly full = $derived(this.puts.length < this.#picks.length && this.takes.length > 0);

	/** Not set until all three choices are made. */
	readonly swap = $derived.by((): Swap | undefined => {
		if (!this.when || !this.takes.length || !this.puts.length) return;
		return { id: this.id, when: this.when, takes: this.takes, puts: this.puts };
	});

	/** The picture of the page without a change, to choose the widgets that leave. */
	readonly asIs = $derived.by((): Shown[] =>
		this.#page.items.map((item) => ({
			...{ id: item.id, widget: item.widget, rect: item, comes: false, small: false },
			chosen: this.takes.includes(item.id)
		}))
	);

	/** The picture of the page: as it will be, or as it is until the choices are made. */
	readonly shown = $derived.by((): Shown[] => {
		if (!this.swap) return this.asIs;
		const page = this.#page;
		const manifests = this.#source.manifests();
		const { places } = show(page, [this.swap]);
		const comes = this.swap.puts;
		const own = page.items.filter(({ id }) => !comes.some((put) => put.id === id));
		return [...own, ...comes].flatMap(({ id, widget }) => {
			const rect = places.get(id);
			const put = comes.some((other) => other.id === id);
			return rect
				? {
						...{ id, widget, rect, comes: put },
						chosen: !put && this.takes.includes(id),
						small: put && isSmall(page, rect, manifests.get(widget))
					}
				: [];
		});
	});

	/** The widget right of `id` with the same height, if both come in. The line between them moves. */
	next(id: string): Placement | undefined {
		const a = this.puts.find((put) => put.id === id);
		return a && this.puts.find((b) => b.y === a.y && b.h === a.h && b.x === a.x + a.w);
	}

	/**
	 * Starts to move the line between `id` and the widget on its right. The function that it returns
	 * moves the line `by` columns from where it was at the start.
	 */
	moveLine(id: string): (by: number) => void {
		const right = this.next(id);
		const [a, b] = [this.#rects.get(id), right && this.#rects.get(right.id)];
		if (!a || !b || !right) return () => {};
		return (by) => {
			const d = Math.max(1 - a.w, Math.min(b.w - 1, by));
			this.#rects = new Map(this.#rects)
				.set(id, { ...a, w: a.w + d })
				.set(right.id, { ...b, x: b.x + d, w: b.w - d });
		};
	}

	/** The pages with this swap. */
	saved(): Page[] {
		const { swap } = this;
		const pages = this.#source.pages();
		return swap ? updateIn(pages, this.#page.id, (page) => saveSwap(page, swap)) : pages;
	}
}
