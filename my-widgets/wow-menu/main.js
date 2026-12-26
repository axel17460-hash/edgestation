// Buttons for the menus of World of Warcraft, alone or beside YouTube.
import { createHelper } from './helper.js';
import { grid, rail } from './layout.js';
import { MENUS } from './menus.js';

// The same pages as the built-in YouTube widget, so both share a sign-in and a layout.
const YOUTUBE = {
	desktop: 'https://www.youtube.com/feed/subscriptions?app=desktop&persist_app=1',
	mobile: 'https://m.youtube.com/feed/subscriptions?app=m&persist_app=1'
};
const VIDEO_FROM = { w: 700, h: 400 }; // the smallest widget with room for both, in CSS px
const CHECK_EVERY = 5000;
const TOAST = 3500;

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
		const { view, side, layout } = api.settings;
		const helper = createHelper(api);
		const menus = MENUS.map((menu) => ({ ...menu, key: api.settings[`key_${menu.id}`].trim() })).filter(
			(menu) => menu.key
		);

		const pad = h('div', 'pad');
		const toast = h('p', 'toast');
		toast.setAttribute('role', 'status');
		const strip = h('div', 'side', pad, toast);
		const root = h('div', 'wow', strip);
		el.append(root);

		let state = 'wait'; // 'wait', 'ok' or 'missing'
		let closeVideo = null;
		let video = null;
		let hideToast = null;

		const tiles = menus.map((menu) => {
			const icon = h('span', 'icon');
			icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${menu.icon}</svg>`;
			// WoW's own picture, when icons/<id>.png is there. It is Blizzard's art, so not in the repo.
			const art = new Image();
			art.alt = '';
			art.draggable = false;
			art.onload = () => icon.replaceChildren(art);
			art.src = api.asset(`icons/${menu.id}.png`);
			const tile = h('button', 'tile', icon, h('span', 'label', menu.label));
			tile.type = 'button';
			tile.setAttribute('aria-label', menu.label);
			tile.addEventListener(
				'click',
				api.guard(() => press(menu, tile))
			);
			return tile;
		});

		function say(text) {
			hideToast?.();
			toast.textContent = text;
			toast.classList.add('on');
			hideToast = api.after(TOAST, () => toast.classList.remove('on'));
		}

		async function press(menu, tile) {
			const result = await helper.press(menu.key);
			if (result === 'ok') {
				tile.classList.add('sent');
				api.after(220, () => tile.classList.remove('sent'));
				return;
			}
			say(SAY[result] ?? SAY.missing);
			if (result === 'missing') connect();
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
			const both =
				view === 'youtube' || (view === 'auto' && w >= VIDEO_FROM.w && height >= VIDEO_FROM.h);
			showVideo(both);

			const tall = height > w;
			const count = Math.max(tiles.length, 1);
			const plan = both ? rail(w, height, count, tall) : grid(w, height, count);
			root.className = `wow${both ? ' both' : ''}${tall ? ' tall' : ''}${side === 'right' ? ' right' : ''}`;
			strip.style.flexBasis = both ? `${plan.size}px` : '';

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
			pad.className = `pad${plan.font ? '' : ' bare'}`;
			pad.style.gridTemplateColumns = `repeat(${plan.cols}, minmax(0, 1fr))`;
			pad.style.gridAutoRows = `calc((100% - ${(plan.rows - 1) * plan.gap}px) / ${plan.rows})`;
			pad.style.setProperty('--gap', `${plan.gap}px`);
			pad.style.setProperty('--icon', `${plan.icon}px`);
			pad.style.setProperty('--font', `${plan.font}px`);
			pad.replaceChildren(...tiles.slice(0, plan.count));
		}

		function showVideo(on) {
			if (on === Boolean(video)) return;
			if (on) {
				video = h('div', 'video', 'YouTube');
				root.append(video);
				closeVideo = api.webview(video, YOUTUBE[layout] ?? YOUTUBE.desktop);
			} else {
				closeVideo?.();
				video.remove();
				video = closeVideo = null;
			}
		}

		const observer = new ResizeObserver(api.guard(draw));
		observer.observe(el);
		api.onDispose(() => observer.disconnect());

		connect();
		// Only looks for a helper that was missing: once it answers, the taps tell the rest.
		api.every(CHECK_EVERY, async () => {
			if (state === 'missing' && !connecting && (await helper.alive())) setState('ok');
		});
	}
};
