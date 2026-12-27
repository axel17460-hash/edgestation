import { invoke } from '@tauri-apps/api/core';
import { mediaChanges } from './api/media';
import type { Cleanup, MediaInfo } from './types';

/** The browsers, as Windows and Linux name them in a media session. Firefox has a number there. */
const BROWSER =
	/\barc\b|brave|chrom|firefox|308046B0AF4A39CB|floorp|librewolf|msedge|opera|thorium|vivaldi|waterfox|\bzen\b/i;

let apps = $state.raw<string[]>([]);

/**
 * True while an app plays. With `video`, the sound of a browser does not count, because it is the
 * sound of the video that the page shows.
 */
export const musicPlays = (video: boolean) => apps.some((app) => !video || !BROWSER.test(app));

/** Follows what plays, until the returned function runs. */
export function watchMusic(): Cleanup {
	let open = true;
	const read = () =>
		invoke<MediaInfo[]>('media_sessions')
			.then((sessions) => {
				if (open) apps = sessions.filter(({ playing }) => playing).map(({ app }) => app);
			})
			.catch(console.error);
	const stop = mediaChanges(() => void read());
	void read();
	return () => {
		open = false;
		stop();
	};
}
