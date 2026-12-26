// Buttons for the menus of World of Warcraft.
import { BAR, drawCharacter, fits, parse } from './character.js';
import { createHelper } from './helper.js';
import { grid } from './layout.js';
import { MENUS } from './menus.js';
import { BACK, PROFESSIONS } from './professions.js';

const CHECK_EVERY = 5000;
const READ_EVERY = 30_000;
const TOAST = 3500;
const DIP = 120; // how long a sent button stays pressed
const CHOICE = 8000; // the professions go away by themselves

const SAY = {
	focus: 'Click on WoW first: another window is in front.',
	key: 'This key cannot be sent. Change it in the widget’s settings.',
	refused: 'Windows refused the key. If WoW runs as administrator, start it normally.',
	missing: 'The helper is not running.'
};

function h(tag, className, ...children) {
	const el = document.createElement(tag);
	el.className = className;
	el.append(...children);
	return el;
}

export default {
	mount(el, api) {
		const helper = createHelper(api);
		const own = api.settings.keys === 'own';
		const showBar = api.settings.character === 'show';
		const menus = MENUS.map((menu) => ({
			...menu,
			key: own ? api.settings[`key_${menu.id}`].trim() : menu.addon
		})).filter((menu) => menu.key);

		const pad = h('div', 'pad');
		const toast = h('p', 'toast');
		toast.setAttribute('role', 'status');
		const foot = h('div', 'foot');
		const root = h('div', 'wow', pad, foot, toast);
		el.append(root);

		let state = 'wait'; // 'wait', 'ok' or 'missing'
		let hideToast = null;
		let character = null;

		function button(menu, onTap) {
			const icon = h('span', 'icon');
			icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${menu.icon}</svg>`;
			// WoW's own picture, when icons/<id>.png is there. It is Blizzard's art, so not in the repo.
			const art = new Image();
			art.alt = '';
			art.draggable = false;
			art.onload = () => icon.replaceChildren(art);
			if (menu.id !== BACK.id) art.src = api.asset(`icons/${menu.id}.png`);
			const tile = h('button', 'tile', icon, h('span', 'label', menu.label));
			tile.type = 'button';
			tile.setAttribute('aria-label', menu.label);
			// A touch does not leave the focus ring behind.
			tile.addEventListener('pointerdown', (event) => event.preventDefault());
			tile.addEventListener(
				'click',
				api.guard(() => onTap(tile))
			);
			return tile;
		}

		const tiles = menus.map((menu) =>
			button(menu, (tile) => (menu.id === 'professions' && crafts() ? choose() : press(menu.key, tile)))
		);

		// Professions takes two taps: the first shows the character's own, the second opens one in the game.
		let choice = null; // their buttons, while they are up
		let closing = null;

		function crafts() {
			const known = own ? [] : (character?.professions ?? []);
			const list = PROFESSIONS.filter(({ line }) => known.includes(line));
			return list.length ? list : null;
		}

		function choose() {
			const book = menus.find(({ id }) => id === 'professions');
			const open = (menu) =>
				button(menu, async (tile) => {
					if (await press(menu.key, tile)) closeSoon(DIP);
					else closeSoon(CHOICE);
				});
			choice = [button(BACK, back), ...crafts().map(open), open({ ...book, id: 'book', label: 'All' })];
			closeSoon(CHOICE);
			draw();
		}

		function closeSoon(ms) {
			closing?.();
			closing = api.after(ms, back);
		}

		function back() {
			closing?.();
			closing = null;
			choice = null;
			draw();
		}

		function say(text) {
			hideToast?.();
			toast.textContent = text;
			toast.classList.add('on');
			hideToast = api.after(TOAST, () => toast.classList.remove('on'));
		}

		async function press(key, tile) {
			const result = await helper.press(key);
			if (result === 'ok') {
				tile.classList.add('sent');
				api.after(DIP, () => tile.classList.remove('sent'));
				return true;
			}
			say(SAY[result] ?? SAY.missing);
			if (result === 'missing') connect();
			return false;
		}

		let connecting = false;
		async function connect() {
			if (connecting) return;
			connecting = true;
			const found = await helper.connect();
			connecting = false;
			setState(found ? 'ok' : 'missing');
		}

		function setState(next) {
			if (next === state) return;
			state = next;
			draw();
		}

		function notice(title, text, retry) {
			const box = h('div', 'notice', h('b', '', title), h('p', '', text));
			if (retry) {
				const button = h('button', 'retry', 'Try again');
				button.type = 'button';
				button.addEventListener(
					'click',
					api.guard(async () => {
						button.disabled = true;
						await connect();
						button.disabled = false;
					})
				);
				box.append(button);
			}
			return box;
		}

		function draw() {
			const w = root.clientWidth;
			const height = root.clientHeight;
			if (!w || !height) return;
			foot.replaceChildren();
			root.style.setProperty('--foot', '0px');

			if (state === 'missing') {
				pad.className = 'pad say';
				pad.replaceChildren(
					notice('One step left', 'Open this widget’s folder, then helper, and run Install once.', true)
				);
				return;
			}
			if (!tiles.length) {
				pad.className = 'pad say';
				pad.replaceChildren(notice('No buttons', 'Give a menu its key in the widget’s settings.'));
				return;
			}
			const bar = showBar && character && fits(w, height) ? BAR : 0;
			if (bar) foot.append(drawCharacter(character, w));
			root.style.setProperty('--foot', `${bar}px`);
			const shown = choice ?? tiles;
			const plan = grid(w, height - bar, shown.length, api.settings.names === 'show');
			pad.className = `pad${plan.font ? '' : ' bare'}`;
			pad.style.gridTemplateColumns = `repeat(${plan.cols}, minmax(0, 1fr))`;
			pad.style.gridAutoRows = `calc((100% - ${(plan.rows - 1) * plan.gap}px) / ${plan.rows})`;
			pad.style.setProperty('--gap', `${plan.gap}px`);
			pad.style.setProperty('--icon', `${plan.icon}px`);
			pad.style.setProperty('--font', `${plan.font}px`);
			pad.replaceChildren(...shown.slice(0, plan.count));
		}

		const observer = new ResizeObserver(api.guard(draw));
		observer.observe(el);
		api.onDispose(() => observer.disconnect());

		connect();
		if (showBar || !own) {
			let last = '';
			api.every(READ_EVERY, async () => {
				const text = await helper.character();
				if (text === last || text === 'missing') return;
				last = text;
				character = parse(text);
				draw();
			});
		}
		// Only looks for a helper that was missing: once it answers, the taps tell the rest.
		api.every(CHECK_EVERY, async () => {
			if (state === 'missing' && !connecting && (await helper.alive())) setState('ok');
		});
	}
};
