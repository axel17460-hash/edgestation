// Your character as the Edge Menus addon left it at the last logout or /reload.
const CLASS = {
	WARRIOR: '#c69b6d',
	PALADIN: '#f48cba',
	HUNTER: '#aad372',
	ROGUE: '#fff468',
	PRIEST: '#ffffff',
	SHAMAN: '#3f8ff0',
	MAGE: '#3fc7eb',
	WARLOCK: '#9d8bf0',
	DRUID: '#ff7c0a'
};
export const BAR = 68; // its height, in CSS px
const FROM = { w: 240, h: 290 }; // the smallest widget with room for it
const WIDE = 520;

/** The last character played, from the addon's saved variables. Null when there is none. */
export function parse(text) {
	const line = /\["characters"\]\s*=\s*\{\s*(?:\[1\]\s*=\s*)?"([^"]*)"/.exec(text)?.[1];
	if (!line) return null;
	const one = Object.fromEntries(line.split(';').map((part) => part.split(/=(.*)/s).slice(0, 2)));
	for (const key of ['level', 'xp', 'xpmax', 'rested', 'money', 'bags', 'durability', 'time']) {
		one[key] = Number(one[key]) || 0;
	}
	one.professions = (one.professions ?? '').split(' ').filter(Boolean);
	return one.name && one.level ? one : null;
}

export const fits = (w, h) => w >= FROM.w && h >= FROM.h;

function when(seconds) {
	const then = new Date(seconds * 1000);
	const today = then.toDateString() === new Date().toDateString();
	return today
		? then.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
		: then.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

function el(tag, className, ...children) {
	const box = document.createElement(tag);
	box.className = className;
	box.append(...children);
	return box;
}

function gold(money) {
	const box = el('span', 'money');
	const g = Math.floor(money / 10000);
	const s = Math.floor(money / 100) % 100;
	if (g) box.append(g.toLocaleString(), el('i', 'g', 'g'), ' ');
	if (s || !g) box.append(String(s), el('i', 's', 's'));
	return box;
}

export function drawCharacter(one, width) {
	const name = el('b', 'name', one.name);
	if (CLASS[one.class]) name.style.setProperty('--class', CLASS[one.class]);

	const facts = [`Level ${one.level}`];
	const share = (part) => Math.min(100, Math.round((100 * part) / one.xpmax));
	if (one.xpmax) {
		facts.push(`${share(one.xp)}% XP`);
		if (one.rested) facts.push(width < WIDE ? 'rested' : `${Math.round((100 * one.rested) / one.xpmax)}% rested`);
	}
	if (width >= WIDE) {
		facts.push(`${one.bags} free slots`, `Gear ${one.durability}%`);
		if (one.zone) facts.push(one.zone);
	}

	const bar = el(
		'div',
		'character',
		el('div', 'line', name, gold(one.money)),
		el('div', 'line small', el('span', 'facts', facts.join(' · ')), el('span', 'when', `at ${when(one.time)}`))
	);
	if (one.xpmax) {
		const xp = el('div', 'xp', el('span', 'rested'), el('span', 'done'));
		xp.children[0].style.width = `${share(one.xp + one.rested)}%`;
		xp.children[1].style.width = `${share(one.xp)}%`;
		bar.append(xp);
	}
	return bar;
}
