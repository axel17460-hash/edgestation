let files = $state.raw<string[]>([]);

/**
 * The files of the open programs that change a contextual area, the last used one first. Only the
 * Edge window follows them (see `ProgramPages`). In the other windows the list stays empty.
 */
export const openPrograms = {
	get current() {
		return files;
	},
	set current(next: string[]) {
		files = next;
	}
};
