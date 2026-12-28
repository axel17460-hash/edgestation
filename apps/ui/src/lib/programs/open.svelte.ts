import type { Running } from './follower';

let files = $state.raw<string[]>([]);
let front = $state.raw<Running>();

/**
 * The files of the open programs that change something on a page, the last used one first. Only the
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

/** The program in front, in the Edge window. Another window of the same program changes nothing. */
export const frontProgram = {
	get current() {
		return front;
	},
	set current(next: Running | undefined) {
		if (front?.file !== next?.file) front = next;
	}
};
