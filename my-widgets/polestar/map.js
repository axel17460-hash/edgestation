// The map of the zone, with the places of the step on it. The pictures are Wowhead's, made from this
// version of the game, and load when a zone first shows.
import { h } from './dom.js';
import { glyph } from './glyphs.js';

const PICTURES = 'https://wow.zamimg.com/images/wow/classicplus/maps/enus/original/';
const W = 1022;
const H = 668;
const NEAR = 2.5; // goals this close, in percent of the map, share one pin
const ROOM = 70; // px kept free around the pins
const CLOSER = 1.9;

// The game's number for a map, and the number of its zone, which names the picture.
const ZONE = {
	1411: 14, 1412: 215, 1413: 17, 1416: 36, 1417: 45, 1418: 3, 1419: 4, 1420: 85, 1421: 130, 1422: 28, 1423: 139,
	1424: 267, 1425: 47, 1426: 1, 1427: 51, 1428: 46, 1429: 12, 1430: 41, 1431: 10, 1432: 38, 1433: 44, 1434: 33,
	1435: 8, 1436: 40, 1437: 11, 1438: 141, 1439: 148, 1440: 331, 1441: 400, 1442: 406, 1443: 405, 1444: 357,
	1445: 15, 1446: 440, 1447: 16, 1448: 361, 1449: 490, 1450: 493, 1451: 1377, 1452: 618, 1453: 1519, 1454: 1637,
	1455: 1537, 1456: 1638, 1457: 1657, 1458: 1497, 1459: 2597, 2482: 616, 2521: 16593, 2524: 16606, 2548: 16591,
	2652: 16651
};

const placed = (goal) => goal.map && goal.x != null && goal.y != null;

/** The map to show: where the first goal that is left is, else the first place of the step. */
export function mapOf(goals, isDone) {
	const known = goals.filter((goal) => placed(goal) && ZONE[goal.map]);
	return (known.find((goal) => !isDone(goal)) ?? known[0])?.map ?? null;
}

function pins(goals, isDone) {
	const out = [];
	for (const goal of goals) {
		const done = isDone(goal);
		const same = out.find((pin) => Math.hypot(pin.x - goal.x, pin.y - goal.y) < NEAR);
		if (!same) out.push({ x: goal.x, y: goal.y, type: goal.type, done, count: 1 });
		else {
			same.count++;
			if (same.done && !done) Object.assign(same, { type: goal.type, done });
		}
	}
	return out;
}

export function createMap(api) {
	const sheet = h('div', 'sheet');
	const name = h('b', 'zone');
	const el = h('div', 'map', sheet, name);
	let closer = false;
	let at = null;
	let shown = null;
	let points = [];

	/** As close as the pane is filled with every pin in sight. A tap goes closer, another one back. */
	function place() {
		const w = el.clientWidth;
		const height = el.clientHeight;
		if (!w || !height || !points.length) return;
		const xs = points.map(([x]) => (x / 100) * W);
		const ys = points.map(([, y]) => (y / 100) * H);
		const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
		const whole = Math.min(w / W, height / H);
		const full = Math.max(w / W, height / H);
		const fit = Math.min((w - 2 * ROOM) / (right - left || 1), (height - 2 * ROOM) / (bottom - top || 1));
		const scale = Math.max(whole, Math.min(full, fit)) * (closer ? CLOSER : 1);
		const slide = (size, length, middle) =>
			length * scale <= size ? (size - length * scale) / 2 : Math.min(0, Math.max(size - length * scale, size / 2 - middle * scale));
		sheet.style.width = `${W * scale}px`;
		sheet.style.height = `${H * scale}px`;
		sheet.style.left = `${slide(w, W, (left + right) / 2)}px`;
		sheet.style.top = `${slide(height, H, (top + bottom) / 2)}px`;
	}

	el.addEventListener(
		'click',
		api.guard(() => {
			closer = !closer;
			place();
		})
	);
	const observer = new ResizeObserver(api.guard(place));
	observer.observe(el);
	api.onDispose(() => observer.disconnect());

	return {
		el,
		draw(map, goals, isDone, zones, step) {
			if (at !== step) closer = false;
			at = step;
			const here = goals.filter((goal) => goal.map === map && placed(goal));
			const spot = ([x, y], className, ...children) => {
				const box = h('span', className, ...children);
				box.style.left = `${x}%`;
				box.style.top = `${y}%`;
				return box;
			};
			const spots = here.filter((goal) => !isDone(goal)).flatMap((goal) => goal.spots);
			const marks = pins(here, isDone);
			points = [...marks.map(({ x, y }) => [x, y]), ...spots];
			let picture = sheet.querySelector('img');
			if (shown !== map) {
				shown = map;
				picture = new Image();
				picture.alt = '';
				picture.draggable = false;
				el.classList.remove('bare');
				picture.onerror = () => el.classList.add('bare');
				picture.src = `${PICTURES}${ZONE[map]}.jpg`;
			}
			name.textContent = zones[map] ?? '';
			sheet.replaceChildren(
				picture,
				...spots.map((one) => spot(one, 'spot')),
				...marks.map((pin) =>
					spot([pin.x, pin.y], `pin${pin.done ? ' done' : ''}`, glyph(pin.type), pin.count > 1 ? h('i', '', String(pin.count)) : null)
				)
			);
			place();
		}
	};
}
