import type { Page } from '#lib/layout/types.ts';
import { linkOf } from './links';

/** One process of a program. `file` is the file name of its executable, in lower case. */
export interface Running {
	pid: number;
	file: string;
}

/** The question whether to turn to the page of a program that opened. */
export interface Offer {
	/** The name of the program. */
	program: string;
	page: string;
}

/** A program with a page that is open now. */
interface Open {
	file: string;
	pids: Set<number>;
	page: string;
	/** The page to go back to when the program closes. Not set if the program turned no page. */
	back?: string;
}

export interface FollowerHost {
	pages(): Page[];
	/** The id of the page that shows now. */
	shown(): string;
	/** Turns to the page `id`. */
	show(id: string): void;
	/** Shows this offer in place of the one before, or no offer. */
	offer(offer: Offer | undefined): void;
}

/**
 * Turns to the page of a program when the program opens, and back when it closes. A program opens
 * when its window comes to the front for the first time. After that, the user can change the page,
 * and a switch between open windows turns no page. The way back is only for a user who is still
 * on the page of the program.
 */
export class Follower {
	#open: Open[] = [];
	/** The program that the offer on the screen is about. */
	#offered: Open | undefined;
	#host: FollowerHost;

	constructor(host: FollowerHost) {
		this.#host = host;
	}

	/**
	 * The programs that are open when the Edge starts, the last used one first. Only the first one
	 * with a page turns the page. The others count as open, so they do not turn it later.
	 */
	start(programs: Running[]) {
		const linked = programs.filter(({ file }) => linkOf(this.#host.pages(), file));
		const first = linked.find(({ file }) => !this.#open.some((open) => open.file === file));
		for (const { pid, file } of linked) {
			if (file === first?.file) continue;
			const known = this.#open.find((open) => open.file === file);
			if (known) known.pids.add(pid);
			else {
				const { page } = linkOf(this.#host.pages(), file)!;
				this.#open.push({ file, pids: new Set([pid]), page: page.id });
			}
		}
		for (const program of linked) if (program.file === first?.file) this.front(program);
	}

	/** A window of `program` came to the front. */
	front({ pid, file }: Running) {
		const known = this.#open.find((program) => program.file === file);
		if (known) {
			known.pids.add(pid);
			return;
		}
		const link = linkOf(this.#host.pages(), file);
		if (!link) return;
		const program: Open = { file, pids: new Set([pid]), page: link.page.id };
		this.#open.push(program);
		// The newest program decides, so an older offer goes away.
		this.#offer(undefined);
		if (this.#host.shown() === program.page) return;
		if (link.program.ask) this.#offer(program, link.program.name);
		else this.#turn(program);
	}

	/** The processes to check with `keep`. */
	get running(): Running[] {
		return this.#open.flatMap(({ file, pids }) => [...pids].map((pid) => ({ pid, file })));
	}

	/** Only the processes `alive` of `checked` still run. A program closes with its last one. */
	keep(checked: Running[], alive: Running[]) {
		const pids = new Set(alive.map((process) => process.pid));
		for (const { pid, file } of checked) {
			if (pids.has(pid)) continue;
			const program = this.#open.find((program) => program.file === file);
			if (program?.pids.delete(pid) && !program.pids.size) this.#closed(program);
		}
	}

	/** The user answers the offer. */
	answer(yes: boolean) {
		const program = this.#offered;
		this.#offer(undefined);
		if (yes && program) this.#turn(program);
	}

	/** Another page shows, whatever turned it. An offer for that page has no use now. */
	turned() {
		if (this.#offered?.page === this.#host.shown()) this.#offer(undefined);
	}

	#offer(program: Open, name: string): void;
	#offer(program: undefined): void;
	#offer(program: Open | undefined, name = '') {
		if (!program && !this.#offered) return;
		this.#offered = program;
		this.#host.offer(program && { program: name, page: program.page });
	}

	#turn(program: Open) {
		const from = this.#host.shown();
		if (from === program.page) return;
		program.back = from;
		this.#host.show(program.page);
	}

	#closed(program: Open) {
		this.#open = this.#open.filter((other) => other !== program);
		if (this.#offered === program) this.#offer(undefined);
		const { page, back } = program;
		if (back === undefined) return;
		// A program that opened on top of this one must not go back to a page that is done.
		for (const other of this.#open) {
			if (other.back === page) other.back = back === other.page ? undefined : back;
		}
		// Another open program can have the same page, which it then keeps.
		if (this.#host.shown() !== page) return;
		const heir = this.#open.find((other) => other.page === page);
		if (heir) heir.back ??= back;
		else this.#host.show(back);
	}
}
