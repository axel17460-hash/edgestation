// The link to "WoW Menu Keys", the small program that presses the keys: widgets cannot.
const ADDRESS = 'http://127.0.0.1:47823';
const APP = 'WoW Menu Keys'; // its name in the Start menu
const HEADERS = { 'X-Wow-Menu': '1' }; // web pages cannot send this header to it
const TRIES = 8;

export function createHelper(api) {
	async function ask(path, method = 'GET') {
		try {
			const response = await api.fetch(ADDRESS + path, {
				method,
				headers: HEADERS,
				signal: AbortSignal.timeout(2000)
			});
			return (await response.text()).trim();
		} catch {
			return 'missing';
		}
	}

	const alive = async () => (await ask('/')) === 'ok';
	const wait = (ms) => new Promise((done) => api.after(ms, done));

	return {
		alive,

		/** Presses `key` once. Resolves 'ok', or why it did not: 'focus', 'key', 'refused', 'missing'. */
		press: (key) => ask(`/press?key=${encodeURIComponent(key)}`, 'POST'),

		/** What the addon saved, as the game wrote it. */
		character: () => ask('/character'),

		/** Finds the helper, and starts it when it is installed but closed. */
		async connect() {
			if (await alive()) return true;
			try {
				const app = (await api.apps.list()).find(({ name }) => name === APP);
				if (!app) return false;
				await api.apps.launch(app.id);
			} catch {
				return false;
			}
			for (let i = 0; i < TRIES; i++) {
				await wait(300);
				if (await alive()) return true;
			}
			return false;
		}
	};
}
