// The way to the game: "WoW Menu Keys", the helper of the WoW Menus widget. It presses one key for one
// tap, and reads the file where the Edge Polestar addon leaves the guide.
const ADDRESS = 'http://127.0.0.1:47823';
const HEADERS = { 'X-Wow-Menu': '1' }; // web pages cannot send this header to it
const APP = 'WoW Menu Keys'; // its name in the Start menu
const TRIES = 8;

// The same combinations as in the addon (Guide.lua).
export const KEYS = { sync: 'Alt+Shift+F2', window: 'Alt+Shift+F1' };

export function createLink(api) {
	async function ask(path, method = 'GET') {
		try {
			const response = await api.fetch(ADDRESS + path, { method, headers: HEADERS, signal: AbortSignal.timeout(2000) });
			return (await response.text()).trim();
		} catch {
			return null;
		}
	}

	return {
		/** What the addons saved, as the game wrote it. Null when the helper does not answer. */
		read: () => ask('/character'),

		/** Presses a key once. Resolves 'ok', or why it did not: 'focus', 'refused', 'key' or null. */
		press: (key) => ask(`/press?key=${encodeURIComponent(key)}`, 'POST'),

		/** Starts the helper when it is installed but closed. */
		async start() {
			try {
				const app = (await api.apps.list()).find(({ name }) => name === APP);
				if (!app) return false;
				await api.apps.launch(app.id);
			} catch {
				return false;
			}
			for (let i = 0; i < TRIES; i++) {
				await new Promise((done) => api.after(300, done));
				if ((await ask('/')) === 'ok') return true;
			}
			return false;
		}
	};
}
