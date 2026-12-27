import { listOpenPrograms, type OpenProgram } from '#lib/tauri/open-programs.ts';
import type { Page } from '#lib/layout/types.ts';

/** The programs that the user can pick: the open ones, and those that `pages` use already. */
export class ProgramList {
	#open = $state.raw<OpenProgram[]>([]);
	#pages: () => Page[];
	reading = $state(false);
	error = $state<string>();

	constructor(pages: () => Page[]) {
		this.#pages = pages;
	}

	read = async () => {
		this.reading = true;
		this.error = undefined;
		try {
			this.#open = await listOpenPrograms();
		} catch (e) {
			this.error = `Couldn't list the open programs: ${e}`;
		} finally {
			this.reading = false;
		}
	};

	/** Without the programs `taken`, by file. A program that a page uses can be closed now. */
	without(taken: string[]): OpenProgram[] {
		const used = this.#pages().flatMap((page) => [
			...(page.programs ?? []),
			...page.items.flatMap((item) => item.contexts?.flatMap(({ program }) => program ?? []) ?? [])
		]);
		const seen = new Set(taken);
		return [...this.#open, ...used]
			.filter(({ file }) => !seen.has(file) && seen.add(file))
			.map(({ file, name }) => ({ file, name }));
	}
}
