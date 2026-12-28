import { isLinked, pick } from '#lib/layout/moments.ts';
import type { Page } from '#lib/layout/types.ts';

/** One process of a program. `file` is the file name of its executable, in lower case. */
export interface Running {
	pid: number;
	file: string;
}

export interface FollowerHost {
	pages(): Page[];
	/** The id of the page that shows now. */
	shown(): string | undefined;
	/** Turns to the page `id`. */
	show(id: string): void;
}

/**
 * Turns the Edge to the page for what goes on (see `pick`), and back when it ends. Something that
 * starts turns the page. After that, the user can go to another page and stays there until the
 * next thing starts. Something that ends turns the page only for a user who is still on its page.
 */
export class Follower {
	#host: FollowerHost;
	#on: readonly string[] = [];
	/** The page for what goes on. */
	#picked: string | undefined;
	/** The page to go back to. */
	#back: string | undefined;
	/** The last page that showed and that nothing brings. */
	#home: string | undefined;
	#held = false;
	/** True if something started while the follower was held. */
	#missed = false;

	constructor(host: FollowerHost) {
		this.#host = host;
	}

	/** What goes on now, the last one that started first (see `moments.ts`). */
	update(on: readonly string[]) {
		const started = on.some((key) => !this.#on.includes(key));
		this.#on = on;
		this.#follow(started);
	}

	/** Another page shows, whatever turned it. */
	turned() {
		const page = this.#host.pages().find(({ id }) => id === this.#host.shown());
		if (page && !isLinked(page)) this.#home = page.id;
	}

	/** The pages changed. This turns no page by itself. */
	changed() {
		// The release finds out.
		if (this.#held) return;
		this.#picked = pick(this.#host.pages(), this.#on)?.id;
	}

	/** Turns no page until `release`, for example while the user arranges one. */
	hold() {
		this.#held = true;
	}

	/** Follows again. With `now`, it goes to the page for what goes on at once. */
	release(now = false) {
		if (!this.#held) return;
		this.#held = false;
		const started = now || this.#missed;
		this.#missed = false;
		if (now) {
			// So that the user leaves a page that something else brought.
			const page = this.#host.pages().find(({ id }) => id === this.#host.shown());
			this.#picked = page && isLinked(page) ? page.id : undefined;
		}
		this.#follow(started);
	}

	#follow(started: boolean) {
		if (this.#held) {
			this.#missed ||= started;
			return;
		}
		const pages = this.#host.pages();
		const before = this.#picked;
		const next = pick(pages, this.#on)?.id;
		this.#picked = next;
		const shown = this.#host.shown();
		const here = before !== undefined && shown === before;
		if (next === before) return;
		if (next !== undefined) {
			if (!started && !here) return;
			if (next === shown) return;
			// Not a page that something else brought, because that can be over by then.
			if (!here) this.#back = shown;
			this.#host.show(next);
		} else if (here) {
			const exists = (id: string | undefined) => id !== before && pages.some((p) => p.id === id);
			const back = [this.#back, this.#home, pages.find((page) => !isLinked(page))?.id].find(exists);
			this.#back = undefined;
			if (back !== undefined) this.#host.show(back);
		}
	}
}
