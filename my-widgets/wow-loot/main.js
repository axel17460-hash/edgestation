// What each boss of World of Warcraft drops.
import { lastCharacter, placeOf } from './character.js';
import { className, isClass, isRecipe, suits } from './classes.js';
import { h, tap } from './dom.js';
import { createTooltips } from './tooltips.js';

const LOOK_EVERY = 20_000;
const TWO_PANES = 560; // CSS px: bosses beside their loot
const THREE_PANES = 1080; // and the item beside both
const QUEST = /quest item/i;

const chevron = (d) => {
	const box = h('span', 'chevron');
	box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
	return box;
};
const LEFT = 'M15 5l-7 7 7 7';
const RIGHT = 'M9 5l7 7-7 7';
const DOWN = 'M5 9l7 7 7-7';

const levels = ({ level: [low, high] }) => (low === high ? `Level ${low}` : `Level ${low}–${high}`);

export default {
	async mount(el, api) {
		const root = h('div', 'loot');
		el.append(root);

		const tooltips = createTooltips(api);
		let places;
		let saved;
		let me;
		try {
			[places, saved, me] = await api.loading(
				Promise.all([
					fetch(api.asset('data/loot.json')).then(async (response) => (await response.json()).places),
					api.storage.instance.get('at'),
					lastCharacter(api),
					tooltips.ready
				])
			);
		} catch {
			root.append(
				h('div', 'notice', h('b', '', 'No loot tables'), h('p', '', 'The file data/loot.json is missing from this widget’s folder.'))
			);
			return;
		}

		let place = places.find(({ name }) => name === saved?.place) ?? null;
		let boss = Math.max(0, place?.bosses.findIndex(({ name }) => name === saved?.boss) ?? 0);
		let seen = saved?.seen ?? 0; // the save of the character that was followed last
		let item = null;
		let everything = saved?.everything ?? false;
		let view = place ? 'loot' : 'places';
		let panes = 0;

		const wanted = () => (api.settings.class === 'auto' ? (me?.class ?? 'ALL') : api.settings.class);

		function keep() {
			api.storage.instance.set('at', { place: place?.name, boss: place?.bosses[boss].name, seen, everything });
		}

		function go(next, bossIndex = 0) {
			place = next;
			boss = bossIndex;
			item = null;
			view = 'loot';
			keep();
			draw();
		}

		/** Opens the instance the character was saved in, once for each save. */
		function follow() {
			if (!me || me.time <= seen) return false;
			seen = me.time;
			const here = placeOf(places, me.zone);
			if (here && here !== place) go(here);
			else keep();
			return true;
		}

		function picture(one, size) {
			const box = h('span', `pic q${one.q}`);
			box.style.setProperty('--size', `${size}px`);
			const show = () => {
				const src = tooltips.picture(one.id);
				if (!src) return false;
				const img = new Image();
				img.alt = '';
				img.draggable = false;
				img.onload = () => box.replaceChildren(img);
				img.src = src;
				return true;
			};
			box.append(h('i', '', one.slot[0]));
			if (!show()) tooltips.get(one.id).then(show);
			return box;
		}

		function placesView() {
			const level = me?.level ?? 0;
			const fits = (one) => !one.raid && level >= one.level[0] && level <= one.level[1];
			const tile = (one) => {
				const button = tap(
					api,
					`place${one === place ? ' on' : ''}${one.art ? ' art' : ''}`,
					() => go(one),
					h('b', '', one.name),
					h('span', '', one.raid ? `Raid · ${levels(one)}` : levels(one))
				);
				if (one.art) button.style.setProperty('--art', `url("${api.asset(`data/art/${one.art}`)}")`);
				return button;
			};
			const group = (title, list) => (list.length ? [h('h3', '', title), h('div', 'places', ...list.map(tile))] : []);
			const now = places.filter(fits);
			const scroll = h(
				'div',
				'scroll',
				...group(`For level ${level}`, now),
				...group(now.length ? 'Other dungeons' : 'Dungeons', places.filter((one) => !one.raid && !fits(one))),
				...group('Raids', places.filter(({ raid }) => raid))
			);
			const head = h('div', 'head', h('b', 'title', 'Choose a dungeon'));
			if (place) head.prepend(tap(api, 'square', () => ((view = 'loot'), draw()), chevron(LEFT)));
			root.replaceChildren(head, scroll);
			api.scrollbars(scroll);
		}

		function header() {
			const button = tap(
				api,
				`where${place.art ? ' art' : ''}`,
				() => ((view = 'places'), draw()),
				h('span', 'names', h('b', '', place.name), h('small', '', place.raid ? 'Raid' : levels(place))),
				chevron(DOWN)
			);
			if (place.art) button.style.setProperty('--art', `url("${api.asset(`data/art/${place.art}`)}")`);
			return button;
		}

		function showAll(yes) {
			everything = yes;
			item = null;
			keep();
			draw();
		}

		/** Whose loot is on screen. Nothing when the class is not known. */
		function filter() {
			const who = wanted();
			if (!isClass(who)) return null;
			return tap(
				api,
				`filter${everything ? '' : ' on'}`,
				() => showAll(!everything),
				everything ? 'All loot' : className(who)
			);
		}

		function openBoss(index) {
			boss = index;
			item = null;
			tooltips.drop();
			keep();
			draw();
		}

		function stepper() {
			const step = (by) => openBoss((boss + by + place.bosses.length) % place.bosses.length);
			const one = place.bosses[boss];
			return h(
				'div',
				'stepper',
				tap(api, 'square', () => step(-1), chevron(LEFT)),
				h('span', 'names', h('b', '', one.name), h('small', '', `${one.tag ? `${one.tag} · ` : ''}${boss + 1} of ${place.bosses.length}`)),
				tap(api, 'square', () => step(1), chevron(RIGHT))
			);
		}

		function bossList() {
			const who = everything ? 'ALL' : wanted();
			const list = place.bosses.map((one, index) => {
				const count = one.loot.filter((i) => !isRecipe(i) && suits(who, i)).length;
				return tap(
					api,
					`boss${index === boss ? ' on' : ''}${count ? '' : ' none'}`,
					() => openBoss(index),
					h('span', 'names', h('b', '', one.name), one.tag ? h('small', '', one.tag) : null),
					h('span', 'count', String(count))
				);
			});
			const scroll = h('div', 'bosses', ...list);
			api.scrollbars(scroll);
			return scroll;
		}

		function choose(one) {
			item = one;
			draw();
		}

		function lootList() {
			const who = everything ? 'ALL' : wanted();
			const all = place.bosses[boss].loot;
			const gear = all.filter((one) => !isRecipe(one));
			const recipes = api.settings.recipes === 'show' ? all.filter(isRecipe) : [];
			const mine = gear.filter((one) => suits(who, one)).sort((a, b) => QUEST.test(a.slot) - QUEST.test(b.slot) || b.q - a.q);
			if (panes === 3 && !item) item = mine[0] ?? null;
			const card = (one) =>
				tap(
					api,
					`item q${one.q}${one === item ? ' on' : ''}`,
					() => choose(one),
					picture(one, panes === 1 ? 48 : 56),
					h('span', 'names', h('b', '', one.name), h('span', 'slot', one.slot), one.stats ? h('span', 'stats', one.stats) : null)
				);
			const parts = mine.length
				? [h('div', 'items', ...mine.map(card))]
				: [h('div', 'notice', h('b', '', isClass(who) ? `Nothing for a ${className(who).toLowerCase()}` : 'No gear'), h('p', '', gear.length ? 'Tap the class above to see all the loot.' : 'This boss only drops recipes.'))];
			const others = gear.length - mine.length;
			if (mine.length && others) parts.push(tap(api, 'more', () => showAll(true), `${others} more for other classes`));
			if (recipes.length) parts.push(h('h3', '', 'Recipes'), h('div', 'items', ...recipes.map(card)));
			const scroll = h('div', 'scroll', ...parts);
			api.scrollbars(scroll);
			return scroll;
		}

		function detail(closable) {
			const one = item;
			const body = h('div', 'lines');
			const chance = h('span', 'chance');
			const percent = (value) => (chance.textContent = value ? `Drops ${value < 10 ? value.toFixed(1) : Math.round(value)}% of the time` : '');
			percent(one.pct);
			const line = (left, right, tone) => h('p', tone, h('span', '', left), right ? h('span', '', right) : null);
			const basic = () => [
				line(one.slot),
				...(one.stats ? one.stats.split(' · ').map((stat) => line(stat)) : []),
				...(one.req ? [line(`Requires Level ${one.req}`)] : [])
			];
			body.append(...basic());
			tooltips.get(one.id).then((full) => {
				if (item !== one) return;
				if (full) {
					body.replaceChildren(...full.lines.map(({ left, right, tone }) => line(left, right, tone)));
					if (full.chance) percent(full.chance);
				} else body.append(line('The full tooltip could not be loaded.', '', 'dim'));
			});
			const scroll = h('div', 'scroll', body, one.from ? h('p', 'dim', `From ${one.from}`) : null, chance);
			api.scrollbars(scroll);
			return h(
				'div',
				`detail q${one.q}${closable ? ' over' : ''}`,
				h('div', 'head', closable ? tap(api, 'square', () => choose(null), chevron(LEFT)) : null, picture(one, 56), h('b', 'title', one.name)),
				scroll
			);
		}

		function draw() {
			const width = root.clientWidth;
			if (!width) return;
			panes = width >= THREE_PANES ? 3 : width >= TWO_PANES ? 2 : 1;
			root.dataset.panes = panes;
			const kept = [...root.querySelectorAll('.bosses, .main > .scroll')].map((box) => [box.className, box.scrollTop]);
			const same = root.dataset.at === `${place?.name}/${boss}/${everything}`;
			if (view === 'places') {
				delete root.dataset.at;
				return placesView();
			}
			const loot = lootList();
			if (panes === 1) {
				root.replaceChildren(h('div', 'main', h('div', 'head', header(), filter()), stepper(), loot));
			} else {
				root.replaceChildren(
					h('div', 'side', header(), bossList()),
					h('div', 'main', h('div', 'head', h('b', 'title', place.bosses[boss].name), filter()), loot),
					...(panes === 3 && item ? [detail(false)] : [])
				);
			}
			if (item && panes < 3) root.append(detail(true));
			// A tap redraws: the lists stay where they were.
			for (const [name, top] of kept) {
				const box = [...root.querySelectorAll('.bosses, .main > .scroll')].find(({ className: now }) => now === name);
				if (box && (same || name.includes('bosses'))) box.scrollTop = top;
			}
			root.dataset.at = `${place.name}/${boss}/${everything}`;
		}

		let shown = 0;
		const observer = new ResizeObserver(
			api.guard(() => {
				const width = root.clientWidth;
				const next = width >= THREE_PANES ? 3 : width >= TWO_PANES ? 2 : 1;
				if (width && next !== shown) {
					shown = next;
					draw();
				}
			})
		);
		observer.observe(root);
		api.onDispose(() => observer.disconnect());
		follow();

		// `after` and not `every`: EdgeStation stops the latter while a game is full screen.
		const look = async () => {
			const before = `${me?.class} ${me?.level}`;
			me = (await lastCharacter(api)) ?? me;
			const place_ = place;
			follow();
			if (place === place_ && `${me?.class} ${me?.level}` !== before) draw();
			api.after(LOOK_EVERY, look);
		};
		api.after(LOOK_EVERY, look);
	}
};
