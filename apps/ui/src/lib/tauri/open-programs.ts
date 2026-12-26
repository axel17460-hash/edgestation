import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import type { Running } from '#lib/programs/follower.ts';
import { cleanupOf } from './events';

/** A program with a window, for the user to pick. */
export interface OpenProgram {
	/** The file name of its executable, in lower case. */
	file: string;
	name: string;
}

export const listOpenPrograms = () => invoke<OpenProgram[]>('open_programs_list');

/** The processes that have a window now, the last used one first. */
export const listWindows = () => invoke<Running[]>('open_programs_windows');

/** Returns the ones of `programs` that still run. */
export const stillRunning = (programs: Running[]) =>
	invoke<Running[]>('open_programs_running', { programs });

/**
 * Calls `fn` with the program in front, first immediately and then each time another window comes
 * to the front. The windows of this app do not count. Returns the function that stops the watch.
 */
export function watchFrontProgram(fn: (program: Running) => void): () => void {
	const listening = getCurrentWebviewWindow().listen<Running>('open-programs:front', (event) =>
		fn(event.payload)
	);
	// Listen first, because the host sends the program in front when the watch starts.
	listening.then(() => invoke('open_programs_watch', { on: true })).catch(console.error);
	const stopListening = cleanupOf(listening);
	return () => {
		stopListening();
		invoke('open_programs_watch', { on: false }).catch(console.error);
	};
}
