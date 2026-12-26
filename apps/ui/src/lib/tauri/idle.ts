import { invoke } from '@tauri-apps/api/core';

const POLL_MS = 15_000;

/**
 * Calls `fn` once nobody used the mouse, the keyboard or a touch screen of the PC for `ms`, in any
 * app. It never calls `fn` where the system cannot tell. Returns a function that stops the wait.
 */
export function onceIdle(ms: number, fn: () => void): () => void {
	let mark: number | undefined;
	let since = Date.now();
	const timer = setInterval(async () => {
		const now = await invoke<number | null>('idle_mark').catch(() => null);
		if (now === null) return;
		if (now !== mark) {
			mark = now;
			since = Date.now();
		} else if (Date.now() - since >= ms) {
			clearInterval(timer);
			fn();
		}
	}, POLL_MS);
	return () => clearInterval(timer);
}
