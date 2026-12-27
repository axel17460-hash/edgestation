import { describe, expect, it } from 'vitest';
import {
	AREA,
	addSwipeWidget,
	areaPrograms,
	besideInStack,
	changeSwipeWidget,
	isArea,
	newArea,
	removeFromArea,
	setAreaWidget,
	shareSpace,
	showWhenBusy,
	stackOf,
	stackWidget,
	shownIn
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

describe('a stack to swipe through', () => {
	const both = addSwipeWidget(addSwipeWidget(page, area.id, 'mixer'), area.id, 'todo');
	const stack = stackOf(both.items[1], () => false);
	const names = stack.map((c) => c.widget);

	it('goes from the programs to the widgets that only a swipe shows', () => {
		expect(names).toEqual(['wow-menu', 'jp-trad', 'media', 'mixer', 'todo']);
	});
	it('is a loop', () => {
		expect(besideInStack(stack, stack[0].id, 1)?.widget).toBe('jp-trad');
		expect(besideInStack(stack, stack[0].id, -1)?.widget).toBe('todo');
		expect(besideInStack(stack, stack[4].id, 1)?.widget).toBe('wow-menu');
		expect(besideInStack(stack.slice(0, 1), stack[0].id, 1)).toBeUndefined();
	});
	it('leaves out a widget that has nothing to show', () => {
		const busy = setAreaWidget(both, area.id, 'voice', { whenBusy: true }).items[1];
		expect(stackOf(busy, () => false).map((c) => c.widget)).toContain('voice');
		expect(stackOf(busy, () => true).map((c) => c.widget)).toEqual(names);
	});
	it('shows its first widget when no other one is picked', () => {
		const only = addSwipeWidget(bare, area.id, 'mixer').items[1];
		expect(shownIn(only, [], () => false)?.widget).toBe('mixer');
		expect(shownIn(both.items[1], [], () => false)?.widget).toBe('media');
	});
	it('changes one of two widgets that only a swipe shows', () => {
		const next = changeSwipeWidget(both, area.id, stack[3].id, 'clock').items[1];
		expect(next.contexts!.map((c) => c.widget)).toEqual([
			...names.slice(2, 3),
			'wow-menu',
			'jp-trad',
			'clock',
			'todo'
		]);
	});
	it('keeps the id of a widget whose place becomes an area', () => {
		const place = stackWidget(empty, 'a').items[0];
		expect(place).toMatchObject({ widget: AREA, x: 0, y: 0, w: 4, h: 2 });
		expect(place.contexts).toEqual([empty.items[0]]);
	});
});
