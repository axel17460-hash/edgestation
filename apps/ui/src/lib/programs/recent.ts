import type { Running } from './follower';

/** The open programs among the ones that change something on the Edge, the last used one first. */
export class Recent {
	#programs: { file: string; pids: Set<number> }[] = [];
	#onchange: (files: string[]) => void;

	constructor(onchange: (files: string[]) => void) {
		this.#onchange = onchange;
	}

	/**
	 * Adds the programs that were open before the first `front`, the last used one first. The
	 * programs that are known already stay before them.
	 */
	add(programs: Running[]) {
		const all = [...this.#programs];
		for (const { pid, file } of programs) {
			const known = all.find((program) => program.file === file);
			if (known) known.pids.add(pid);
			else all.push({ file, pids: new Set([pid]) });
		}
		if (all.length > this.#programs.length) this.#set(all);
	}

	/** A window of `program` came to the front. */
	front({ pid, file }: Running) {
		const program = this.#programs.find((program) => program.file === file);
		program?.pids.add(pid);
		if (program && program === this.#programs[0]) return;
		const others = this.#programs.filter((other) => other !== program);
		this.#set([program ?? { file, pids: new Set([pid]) }, ...others]);
	}

	/** The processes to check with `keep`. */
	get running(): Running[] {
		return this.#programs.flatMap(({ file, pids }) => [...pids].map((pid) => ({ pid, file })));
	}

	/** Only the processes `alive` of `checked` still run. A program closes with its last one. */
	keep(checked: Running[], alive: Running[]) {
		const pids = new Set(alive.map((process) => process.pid));
		for (const { pid, file } of checked) {
			if (pids.has(pid)) continue;
			this.#programs.find((program) => program.file === file)?.pids.delete(pid);
		}
		const open = this.#programs.filter((program) => program.pids.size);
		if (open.length < this.#programs.length) this.#set(open);
	}

	#set(programs: { file: string; pids: Set<number> }[]) {
		this.#programs = programs;
		this.#onchange(programs.map((program) => program.file));
	}
}
