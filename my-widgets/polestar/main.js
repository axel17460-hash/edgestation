// The Polestar guide of World of Warcraft, beside the game.
import { h, tap } from './dom.js';
import { glyph, ICON } from './glyphs.js';
import { parse } from './guide.js';
import { createLink, KEYS } from './link.js';
import { createMap, mapOf } from './map.js';

const LOOK_EVERY = 10_000;
const SYNC_LOOK = 1500; // while the game reloads
const SYNC_WAIT = 90_000;
const SURE = 4000; // the time to confirm a reload
const TOAST = 4000;
const TWO_PANES = 600; // CSS px: the map beside the step
const THREE_PANES = 1120; // and the next steps beside both
const LOW = 450; // px high: what to do comes before the tips

const SAY = {
	focus: 'Click on WoW first: another window is in front.',
	refused: 'Windows refused the key. If WoW runs as administrator, start it normally.',
	key: 'The helper does not know this key. Run Install in the wow-menu folder again.'
};

const sign = (name) => {
	const box = h('span', 'sign');
	box.innerHTML = ICON[name];
	return box;
};

const clock = (seconds) => {
	const then = new Date(seconds * 1000);
	return then.toDateString() === new Date().toDateString()
		? then.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
		: then.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

export default {
	async mount(el, api) {
		const link = createLink(api);
		const body = h('div', 'body');
		const toast = h('p', 'toast');
		toast.setAttribute('role', 'status');
		const root = h('div', 'polestar', body, toast);
		el.append(root);

		const map = createMap(api);
		let guide = null;
		let last; // the file as it was read last: null without the helper
		let at = 0; // the step on screen
		let ticks = new Set(); // "step:goal", ticked here since the last sync
		let panes = 1;
		let syncing = 0; // until when a new save is waited for
		let sure = null; // cancels the question before a reload
		let hideToast = null;
		let stopLook = null;

		const mark = (step, index) => `${step.number}:${index}`;
		const isDone = (step, goal, index) => goal.done || ticks.has(mark(step, index));
		const keep = () => api.storage.instance.set('at', { time: guide.time, at, ticks: [...ticks] });

		function say(text) {
			hideToast?.();
			toast.textContent = text;
			toast.classList.add('on');
			hideToast = api.after(TOAST, () => toast.classList.remove('on'));
		}

		function go(step) {
			at = Math.max(0, Math.min(guide.steps.length - 1, step));
			keep();
			draw();
		}

		async function press(key) {
			let answer = await link.press(key);
			if (answer === null && (await link.start())) answer = await link.press(key);
			if (answer === 'ok') return true;
			say(SAY[answer] ?? 'The helper of WoW Menus is not running.');
			return false;
		}

		/** Two taps: a reload takes the game away for some seconds. */
		async function sync() {
			if (!sure) {
				sure = api.after(SURE, () => ((sure = null), draw()));
				return draw();
			}
			sure();
			sure = null;
			if (await press(KEYS.sync)) {
				syncing = Date.now() + SYNC_WAIT;
				lookIn(SYNC_LOOK);
			}
			draw();
		}

		function syncButton(className = '') {
			const waiting = Date.now() < syncing;
			const text = waiting ? 'Syncing…' : sure ? 'Reload WoW?' : 'Sync';
			const button = tap(api, `sync${sure ? ' sure' : ''}${waiting ? ' waiting' : ''} ${className}`, sync, sign('sync'), h('span', '', text));
			button.disabled = waiting;
			return button;
		}

		function notice(title, text, ...more) {
			root.dataset.panes = 1;
			body.replaceChildren(h('div', 'notice', h('b', '', title), h('p', '', text), ...more));
		}

		function goalRow(goal, done, onTap) {
			const under = [];
			if (goal.note) under.push(h('small', '', goal.note));
			if (panes === 1 && goal.x != null && guide.zones[goal.map])
				under.push(h('small', 'where', `${guide.zones[goal.map]} ${Math.round(goal.x)}, ${Math.round(goal.y)}`));
			const count = goal.max > 1 ? h('span', 'count', `${done ? goal.max : (goal.cur ?? 0)}/${goal.max}`) : null;
			const text = h('span', 'text', h('span', '', goal.text, goal.optional ? h('em', '', ' optional') : null), ...under);
			const className = `goal${done ? ' done' : ''}`;
			if (!onTap) return h('div', className, glyph(goal.type), text, count);
			const row = tap(api, className, onTap, glyph(goal.type), text, count, h('span', 'tick', done ? sign('check') : null));
			row.setAttribute('aria-pressed', done);
			return row;
		}

		function goalRows(step) {
			return step.goals.map((goal, index) => {
				if (goal.type === 'note') return h('p', 'tip', goal.text);
				const id = mark(step, index);
				return goalRow(goal, isDone(step, goal, index), () => {
					// What the game counts as done stays done.
					if (goal.done) return;
					if (!ticks.delete(id)) ticks.add(id);
					keep();
					draw();
				});
			});
		}

		function alongRows() {
			return guide.along.length ? [h('h3', '', 'Along the way'), ...guide.along.map((goal) => goalRow(goal, goal.done))] : [];
		}

		function stepPane(step) {
			const over = step.goals.every((goal, index) => goal.type === 'note' || goal.optional || isDone(step, goal, index));
			const back = tap(api, 'square', () => go(at - 1), sign('left'));
			const next = tap(api, `square${over ? ' go' : ''}`, () => go(at + 1), sign('right'));
			back.disabled = at === 0;
			next.disabled = at === guide.steps.length - 1;
			back.setAttribute('aria-label', 'Step before');
			next.setAttribute('aria-label', 'Next step');
			const low = root.clientHeight < LOW;
			const tips = [step.travel, step.note].filter(Boolean).map((tip) => h('p', 'tip', tip));
			const scroll = h(
				'div',
				'scroll',
				...(low ? [] : tips),
				...goalRows(step),
				...(low ? tips : []),
				...(panes < 3 ? alongRows() : [])
			);
			scroll.dataset.keep = `step ${step.number}`;
			api.scrollbars(scroll);
			const eye = tap(api, 'square', () => press(KEYS.window), sign('window'));
			eye.setAttribute('aria-label', 'Show or hide the Polestar window in the game');
			return h(
				'div',
				'step',
				h('div', 'head', back, h('span', 'names', h('small', '', `Step ${step.number} of ${guide.total}`), h('b', '', step.title)), next),
				scroll,
				h('div', 'foot', h('small', '', `${panes === 3 ? `${guide.who}, as` : 'As'} of ${clock(guide.time)}`), eye, syncButton())
			);
		}

		function nextPane() {
			const rows = guide.steps.map((step, index) => {
				const here = index === at;
				const row = tap(
					api,
					`row${here ? ' on' : ''}${index < at || step.done ? ' done' : ''}`,
					() => go(index),
					h('span', 'number', String(step.number)),
					h('span', 'title', step.title)
				);
				if (here) row.setAttribute('aria-current', 'step');
				return row;
			});
			const scroll = h('div', 'scroll', ...alongRows(), ...(guide.along.length ? [h('h3', '', 'Steps')] : []), ...rows);
			scroll.dataset.keep = 'next';
			api.scrollbars(scroll);
			return h('div', 'next', h('b', 'guide', guide.title), scroll);
		}

		function draw() {
			const width = root.clientWidth;
			if (!width) return;
			if (last === undefined) return;
			if (last === null) {
				return notice(
					'The helper is not running',
					'Polestar reaches the game through the helper of WoW Menus.',
					tap(api, 'wide', async () => ((await link.start()) ? look() : say('Run Install in the wow-menu folder once.')), 'Start it')
				);
			}
			if (!guide) {
				return notice(
					'Waiting for your guide',
					'Close WoW completely and start it again, so it finds the Edge Polestar addon. Then tap Sync.',
					syncButton('wide')
				);
			}
			if (!guide.steps.length) {
				return notice('No guide open', 'Choose a guide in Polestar, then tap Sync.', syncButton('wide'));
			}
			if (guide.finished) return notice('Guide finished', `${guide.title}. Open the next one in Polestar, then tap Sync.`, syncButton('wide'));

			panes = width >= THREE_PANES ? 3 : width >= TWO_PANES ? 2 : 1;
			const step = guide.steps[at];
			const done = (goal) => isDone(step, goal, step.goals.indexOf(goal));
			const where = panes > 1 && api.settings.map !== 'hide' ? mapOf(step.goals, done) : null;
			const kept = new Map([...body.querySelectorAll('.scroll')].map((box) => [box.dataset.keep, box.scrollTop]));
			const moved = root.dataset.at !== String(at);
			root.dataset.at = at;
			root.dataset.panes = panes;
			body.replaceChildren(stepPane(step), ...(where ? [map.el] : []), ...(panes === 3 ? [nextPane()] : []));
			if (where) map.draw(where, step.goals, done, guide.zones, at);
			for (const box of body.querySelectorAll('.scroll')) box.scrollTop = kept.get(box.dataset.keep) ?? 0;
			if (moved && panes === 3) {
				const row = body.querySelector('.row.on');
				const list = row.closest('.scroll');
				list.scrollTop = row.offsetTop - list.offsetTop - list.clientHeight / 4;
			}
		}

		/** A new save of the game: back to the step the game is on. */
		function take(text) {
			last = text;
			const next = parse(text);
			const fresh = next?.time !== guide?.time;
			guide = next;
			if (!guide || !fresh) return;
			syncing = 0;
			at = guide.live;
			ticks = new Set();
			if (guide.steps.length) keep();
		}

		function lookIn(ms) {
			stopLook?.();
			// `after` and not `every`: EdgeStation stops the latter while a game is full screen.
			stopLook = api.after(ms, look);
		}

		async function look() {
			const text = await link.read();
			const waited = syncing && Date.now() > syncing;
			if (waited) {
				syncing = 0;
				say('Nothing new from the game. During a fight it does not sync.');
			}
			if (text !== last) take(text);
			else if (!waited) return lookIn(syncing ? SYNC_LOOK : LOOK_EVERY);
			draw();
			lookIn(syncing ? SYNC_LOOK : LOOK_EVERY);
		}

		const saved = await api.storage.instance.get('at');
		await api.loading(
			(async () => {
				let text = await link.read();
				if (text === null && (await link.start())) text = await link.read();
				take(text);
			})()
		);
		if (guide?.steps.length && saved?.time === guide.time) {
			at = Math.min(saved.at, guide.steps.length - 1);
			ticks = new Set(saved.ticks);
			keep();
		}

		const observer = new ResizeObserver(api.guard(draw));
		observer.observe(root);
		api.onDispose(() => observer.disconnect());
		draw();
		lookIn(LOOK_EVERY);
	}
};
