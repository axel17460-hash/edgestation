import { describe, expect, it } from 'vitest';
import {
	AREA,
	addBeside,
	addProgram,
	areaPrograms,
	isArea,
	newArea,
	removeBeside,
	removeFromArea,
	setAreaWidget,
	shareSpace,
	showWhenBusy,
	stackOf,
	shownIn,
	withoutArea
} from './areas';
import { placementsOf, setPlacementSetting } from './pages';
import type { Page } from './types';

const wow = { file: 'wow.exe', name: 'World of Warcraft' };
const jp = { file: 'jptrad.exe', name: 'JP Trad' };

const empty: Page = {
	id: 'p',
	name: 'Page',
	cols: 8,
	rows: 2,
	items: [{ id: 'a', widget: 'clock', x: 0, y: 0, w: 4, h: 2 }]
};
const area = newArea(empty);
const bare: Page = { ...empty, items: [...empty.items, area] };
const page = [undefined, wow, jp].reduce(
	(p, program, i) => setAreaWidget(p, area.id, ['media', 'wow-menu', 'jp-trad'][i], { program }),
	bare
);
const contexts = page.items[1].contexts!;

it('newArea takes the free half of the page', () => {
	expect(isArea(area)).toBe(true);
	expect(area).toMatchObject({ widget: AREA, x: 4, y: 0, w: 4, h: 2 });
});

describe('shownIn', () => {
	const shown = (...open: string[]) => shownIn(page.items[1], open, () => false)?.widget;

	it('shows the widget of the program that was used last', () => {
		expect(shown('wow.exe')).toBe('wow-menu');
		expect(shown('jptrad.exe', 'wow.exe')).toBe('jp-trad');
	});
	it('shows the other widget without a program of the area', () => {
		expect(shown()).toBe('media');
		expect(shown('notepad.exe')).toBe('media');
	});
	it('shows nothing in an empty area', () => {
		expect(shownIn(bare.items[1], [], () => false)).toBeUndefined();
	});
	it('changes nothing for a program whose widget is not picked yet', () => {
		const later = setAreaWidget(page, area.id, '', { program: wow });
		expect(shownIn(later.items[1], ['wow.exe'], () => false)?.widget).toBe('media');
	});
});

describe('setAreaWidget', () => {
	it('gives another widget a new id and keeps its program', () => {
		const next = setAreaWidget(page, area.id, 'todo', { program: wow }).items[1].contexts!;
		expect(next.map((c) => c.widget)).toEqual(['media', 'todo', 'jp-trad']);
		expect(next[1].program).toEqual(wow);
		expect(next[1].id).not.toBe(contexts[1].id);
	});
	it('keeps the settings when the widget is the same', () => {
		expect(setAreaWidget(page, area.id, 'wow-menu', { program: wow })).toEqual(page);
	});
});

it('removeFromArea removes one program', () => {
	const next = removeFromArea(page, area.id, contexts[1].id);
	expect(areaPrograms([next])).toEqual(['jptrad.exe']);
	expect(areaPrograms([page])).toEqual(['wow.exe', 'jptrad.exe']);
});

it('the widgets of an area are placements of the page', () => {
	expect(placementsOf(page).map((item) => item.widget)).toEqual([
		'clock',
		AREA,
		'media',
		'wow-menu',
		'jp-trad'
	]);
	const set = setPlacementSetting(page, contexts[1].id, 'buttons', 'names');
	expect(set.items[1].contexts![1].settings).toEqual({ buttons: 'names' });
	expect(set.items[1].contexts![0]).toEqual(contexts[0]);
});

describe('a widget that shows only while it has something to show', () => {
	const voice = { id: 'v', widget: 'voice', x: 4, y: 0, w: 2, h: 2, settings: { key: 'k' } };
	const made = showWhenBusy({ ...empty, items: [...empty.items, voice] }, 'v');
	const place = made.items[1];

	it('keeps its id and settings when an area takes its place', () => {
		expect(place).toMatchObject({ widget: AREA, x: 4, y: 0, w: 2, h: 2, givesSpace: true });
		expect(place.contexts).toEqual([{ ...voice, whenBusy: true }]);
	});
	it('goes before the programs, and leaves the area to them while it is idle', () => {
		const both = setAreaWidget(made, place.id, 'wow-menu', { program: wow }).items[1];
		expect(shownIn(both, ['wow.exe'], () => false)?.widget).toBe('voice');
		expect(shownIn(both, ['wow.exe'], () => true)?.widget).toBe('wow-menu');
		expect(shownIn(both, [], () => true)).toBeUndefined();
	});
});

describe('shareSpace', () => {
	const block = (id: string, x: number, y: number, w: number, h: number) => ({
		id,
		widget: id,
		x,
		y,
		w,
		h
	});
	const gap = { ...block('gap', 2, 0, 2, 2), widget: AREA, givesSpace: true };
	const rects = (items: Page['items'], empty = ['gap']) =>
		shareSpace(items, new Set(empty)).map(({ x, y, w, h }) => [x, y, w, h]);

	it('grows the widget on the left first', () => {
		const items = [block('a', 0, 0, 2, 2), gap, block('b', 4, 0, 4, 2)];
		expect(rects(items)[0]).toEqual([0, 0, 4, 2]);
		expect(rects(items)[2]).toEqual([4, 0, 4, 2]);
		expect(shareSpace(items, new Set())).toBe(items);
	});
	it('grows several widgets that make up the side', () => {
		const items = [block('a', 0, 0, 2, 1), block('b', 1, 1, 1, 1), gap];
		expect(rects(items).slice(0, 2)).toEqual([
			[0, 0, 4, 1],
			[1, 1, 3, 1]
		]);
	});
	it('takes another side if the left one does not fit', () => {
		const items = [block('a', 0, 0, 2, 1), gap, block('b', 4, 0, 2, 2)];
		expect(rects(items)[0]).toEqual([0, 0, 2, 1]);
		expect(rects(items)[2]).toEqual([2, 0, 4, 2]);
	});
	it('keeps the cells empty without a fit, or without the choice', () => {
		const items = [block('a', 0, 0, 2, 1), gap];
		expect(rects(items)[0]).toEqual([0, 0, 2, 1]);
		expect(rects([block('a', 0, 0, 2, 2), { ...gap, givesSpace: false }])[0]).toEqual([0, 0, 2, 2]);
	});
});

describe('widgets above and below', () => {
	const add = (p: Page, id: string) =>
		addBeside(addBeside(p, id, 'above', 'mixer'), id, 'below', 'todo');
	const names = (item: Page['items'][0], home = shownIn(item, [], () => false)) =>
		stackOf(item, home).map((c) => c.widget);

	it('go around a widget, which keeps its place', () => {
		const [item] = add(empty, 'a').items;
		expect(item).toMatchObject(empty.items[0]);
		expect(names(item, item)).toEqual(['mixer', 'clock', 'todo']);
	});
	it('go around the widget that an area shows', () => {
		const item = add(page, area.id).items[1];
		expect(names(item)).toEqual(['mixer', 'media', 'todo']);
		expect(
			names(
				item,
				shownIn(item, ['wow.exe'], () => false)
			)
		).toEqual(['mixer', 'wow-menu', 'todo']);
	});
	it('leave out the widget that the area shows already', () => {
		const item = addBeside(page, area.id, 'below', 'wow-menu').items[1];
		expect(names(item)).toEqual(['media', 'wow-menu']);
		expect(
			names(
				item,
				shownIn(item, ['wow.exe'], () => false)
			)
		).toEqual(['wow-menu']);
	});
	it('show in an area that has no other widget', () => {
		expect(names(add(bare, area.id).items[1])).toEqual(['mixer', 'todo']);
	});
	it('can be removed, and set up like any widget', () => {
		const both = add(empty, 'a');
		const id = both.items[0].above![0].id;
		expect(names(setPlacementSetting(both, id, 'k', 'v').items[0], both.items[0])).toHaveLength(3);
		expect(setPlacementSetting(both, id, 'k', 'v').items[0].above![0].settings).toEqual({ k: 'v' });
		expect(placementsOf(both).map((item) => item.widget)).toEqual(['clock', 'mixer', 'todo']);
		expect(placementsOf(removeBeside(both, 'a', id)).map((c) => c.widget)).toEqual([
			'clock',
			'todo'
		]);
	});
	it('keep the swipe widgets of 0.13.3, below the area', () => {
		const swipe = { ...contexts[0], id: 's', widget: 'mixer', swipe: true as const };
		const old = { ...page, items: [{ ...page.items[1], contexts: [...contexts, swipe] }] };
		expect(names(old.items[0])).toEqual(['media', 'mixer']);
		expect(names(removeBeside(old, area.id, 's').items[0])).toEqual(['media']);
	});
	it('stay when the widget shows only while it has something to show', () => {
		const item = showWhenBusy(add(empty, 'a'), 'a').items[0];
		expect(names(item)).toEqual(['mixer', 'clock', 'todo']);
		expect(item.contexts![0]).not.toHaveProperty('above');
	});
});

describe('addProgram', () => {
	const own: Page = {
		...empty,
		items: [
			{ ...empty.items[0], settings: { zone: 'x' }, below: [{ ...empty.items[0], id: 'b' }] }
		],
		spaces: { a: 'keep' }
	};
	const shared = addProgram(own, 'a', wow, 'new');

	it('keeps the widget and its settings for the rest of the time', () => {
		expect(shared.items).toHaveLength(1);
		expect(shared.items[0]).toMatchObject({ id: 'new', widget: AREA, x: 0, w: 4, h: 2 });
		expect(shared.items[0].contexts![0]).toMatchObject({ id: 'a', settings: { zone: 'x' } });
		expect(shared.items[0].contexts![1]).toMatchObject({ widget: '', program: wow });
		expect(shared.spaces).toEqual({ new: 'keep' });
	});
	it('adds to a place that has a program already', () => {
		const both = addProgram(shared, 'new', jp);
		expect(both.items[0].contexts!.map(({ program }) => program?.file)).toEqual([
			undefined,
			'wow.exe',
			'jptrad.exe'
		]);
	});
	it('gives the same page back when the last program goes', () => {
		const context = shared.items[0].contexts![1].id;
		expect(withoutArea(removeFromArea(shared, 'new', context), 'new')).toEqual(own);
		expect(withoutArea(shared, 'new')).toBe(shared);
	});
});
