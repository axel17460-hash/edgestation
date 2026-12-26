// The character played last, which the Edge Menus addon saves at each /reload and logout. The helper of
// the WoW Menus widget reads that file. Without them, this widget works the same but does not know you.
const ADDRESS = 'http://127.0.0.1:47823/character';

/** `{ class, level, zone, time }`, or null when there is none. */
export async function lastCharacter(api) {
	try {
		const response = await api.fetch(ADDRESS, { headers: { 'X-Wow-Menu': '1' }, signal: AbortSignal.timeout(2000) });
		const line = /\["characters"\]\s*=\s*\{\s*(?:\[1\]\s*=\s*)?"([^"]*)"/.exec(await response.text())?.[1];
		if (!line) return null;
		const one = Object.fromEntries(line.split(';').map((part) => part.split(/=(.*)/s).slice(0, 2)));
		return { class: one.class, zone: one.zone ?? '', level: Number(one.level) || 0, time: Number(one.time) || 0 };
	} catch {
		return null;
	}
}

const plain = (name) => name.toLowerCase().replaceAll('’', "'").replace(/^the /, '');
// Where the game and the loot tables disagree on the name.
const ALIAS = { "temple of atal'hakkar": 'sunken temple', 'blackrock spire': 'lower blackrock spire' };

/** The first place of the game zone `zone`: "Dire Maul" has three. */
export function placeOf(places, zone) {
	const wanted = ALIAS[plain(zone)] ?? plain(zone);
	if (!wanted) return null;
	return places.find(({ name }) => plain(name) === wanted) ?? places.find(({ name }) => plain(name).startsWith(`${wanted}: `)) ?? null;
}
