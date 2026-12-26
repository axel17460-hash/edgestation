// Pictures and tooltips of the items, from the tooltip service Wowhead offers to other sites. One small
// request for each item, the first time it shows.
const TOOLTIP = 'https://nether.wowhead.com/forever/tooltip/item/';
const PICTURE = 'https://wow.zamimg.com/images/wow/icons/large/';
const AT_ONCE = 4;
const KEEP = 'icons';
const RETRY = 60_000;
const DROPPED = Symbol('dropped');

/** The tooltip as lines of `{ left, right, tone }`, without its title and prices. */
export function lines(html) {
	const doc = new DOMParser().parseFromString(html, 'text/html');
	doc.querySelectorAll('.whtt-sellprice, .whtt-extra').forEach((el) => el.remove());
	doc.querySelector('b')?.remove();
	const out = [];
	let line = { left: '', right: '', tone: '' };
	const end = () => {
		line.left = line.left.replace(/\s+/g, ' ').trim();
		line.right = line.right.trim();
		if (line.left || line.right) out.push(line);
		line = { left: '', right: '', tone: '' };
	};
	const walk = (node, side, tone) => {
		if (node.nodeType === Node.TEXT_NODE) {
			line[side] += node.data;
			if (node.data.trim()) line.tone ||= tone;
			return;
		}
		if (node.nodeName === 'BR') return end();
		const block = ['TABLE', 'TR', 'DIV'].includes(node.nodeName);
		if (block) end();
		const own = node.classList?.contains('q2') ? 'effect' : node.classList?.contains('q') ? 'dim' : tone;
		node.childNodes.forEach((child) => walk(child, node.nodeName === 'TH' ? 'right' : side, own));
		if (block) end();
	};
	walk(doc.body, 'left', '');
	return out;
}

export function createTooltips(api) {
	const known = new Map(); // id -> promise of the tooltip
	const failed = new Map(); // id -> when
	const waiting = [];
	let running = 0;
	let icons = {};
	let saving = null;
	const ready = api.storage.widget.get(KEEP).then((saved) => (icons = { ...saved, ...icons }));

	function remember(id, icon) {
		if (icons[id] === icon) return;
		icons[id] = icon;
		saving ??= api.after(3000, async () => {
			saving = null;
			icons = { ...(await api.storage.widget.get(KEEP)), ...icons };
			await api.storage.widget.set(KEEP, icons);
		});
	}

	async function ask(id) {
		const response = await api.fetch(TOOLTIP + id, { signal: AbortSignal.timeout(10_000) });
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const { icon, tooltip } = await response.json();
		if (!/^[\w-]+$/.test(icon)) throw new Error('No picture');
		remember(id, icon);
		const chance = /Drop Chance: ([\d.]+)%/.exec(tooltip)?.[1];
		return { icon, lines: lines(tooltip), chance: chance ? Number(chance) : null };
	}

	function next() {
		while (running < AT_ONCE && waiting.length) {
			const { id, done, fail } = waiting.shift();
			running++;
			ask(id)
				.then(done, fail)
				.finally(() => {
					running--;
					next();
				});
		}
	}

	return {
		ready,
		/** The address of the item's picture, or null until it is known. */
		picture: (id) => (icons[id] ? `${PICTURE}${icons[id].toLowerCase()}.jpg` : null),
		/** The tooltip, or null when Wowhead cannot be reached or does not know the item. */
		get(id) {
			if (Date.now() - (failed.get(id) ?? -RETRY) < RETRY) return Promise.resolve(null);
			if (!known.has(id)) {
				const answer = new Promise((done, fail) => waiting.push({ id, done, fail })).catch((error) => {
					if (error !== DROPPED) failed.set(id, Date.now());
					known.delete(id);
					return null;
				});
				known.set(id, answer);
				next();
			}
			return known.get(id);
		},
		/** Forgets what is not asked for yet: another boss is on screen. */
		drop() {
			for (const { fail } of waiting.splice(0)) {
				fail(DROPPED);
			}
		}
	};
}
