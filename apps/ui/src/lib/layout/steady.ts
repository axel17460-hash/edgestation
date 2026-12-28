/** No change comes this long after the last touch. */
export const TOUCH_MS = 3000;
/** The widgets still find out what they have to show this long after a page starts. */
export const START_MS = 5000;

/**
 * Keeps the widgets of a page from jumping around. It gets the ids of the swaps whose moment goes on
 * (`update`), and tells which ones to show (`show`):
 * - a swap comes in at once, and leaves only after `patience` ms without its moment,
 * - with the first one that leaves, the others that wait leave too, so the page changes once,
 * - nothing changes while the user touches the screen (`touched`) or while the layout is locked.
 */
export class Steady {
	#wanted: ReadonlySet<string> = new Set();
	#shown: ReadonlySet<string> = new Set();
	/** When each shown widget had nothing more to show, by id. */
	#gone = new Map<string, number>();
	#touched = -Infinity;
	#started: number;
	#locked = false;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#show: (ids: ReadonlySet<string>) => void;
	#patience: (id: string) => number;

	constructor(show: (ids: ReadonlySet<string>) => void, patience: (id: string) => number) {
		this.#show = show;
		this.#patience = patience;
		this.#started = Date.now();
	}

	update(wanted: ReadonlySet<string>) {
		this.#wanted = wanted;
		const now = Date.now();
		for (const id of this.#gone.keys()) if (wanted.has(id)) this.#gone.delete(id);
		for (const id of this.#shown) {
			if (!wanted.has(id) && !this.#gone.has(id)) this.#gone.set(id, now);
		}
		this.#check();
	}

	touched() {
		this.#touched = Date.now();
	}

	/** Shows what goes on at once, for a user who just changed the swaps. */
	follow() {
		if (!this.#locked) this.#set(this.#wanted);
	}

	/** Keeps the swaps `ids` until it is called without them. */
	lock(ids: readonly string[] | undefined) {
		this.#locked = !!ids;
		if (ids) this.#set(new Set(ids));
		// The page follows again at once, because the user asked for it.
		else this.#set(this.#wanted);
	}

	stop() {
		clearTimeout(this.#timer);
	}

	#set(ids: ReadonlySet<string>) {
		clearTimeout(this.#timer);
		this.#gone.clear();
		if (ids.size === this.#shown.size && [...ids].every((id) => this.#shown.has(id))) return;
		this.#shown = ids;
		this.#show(ids);
	}

	#check() {
		clearTimeout(this.#timer);
		if (this.#locked) return;
		const now = Date.now();
		const comes = [...this.#wanted].some((id) => !this.#shown.has(id));
		if (!comes && !this.#gone.size) return;
		const starting = now - this.#started < START_MS;
		const due = Math.min(...[...this.#gone].map(([id, at]) => at + this.#patience(id)));
		const at = comes || starting ? now : due;
		const free = Math.max(at, this.#touched + TOUCH_MS);
		if (free > now) {
			this.#timer = setTimeout(() => this.#check(), free - now);
			return;
		}
		const leave = starting || due <= now;
		if (leave) return this.#set(this.#wanted);
		const since = new Map(this.#gone);
		this.#set(new Set([...this.#shown, ...this.#wanted]));
		// Those that wait to leave go on waiting.
		this.#gone = since;
		this.#timer = setTimeout(() => this.#check(), due - now);
	}
}
