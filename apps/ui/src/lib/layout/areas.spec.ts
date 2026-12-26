import { describe, expect, it } from 'vitest';
import {
	AREA,
	areaPrograms,
	isArea,
	newArea,
	removeFromArea,
	setAreaWidget,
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
	(p, program, i) => setAreaWidget(p, area.id, ['media', 'wow-menu', 'jp-trad'][i], program),
	bare
);
const contexts = page.items[1].contexts!;

it('newArea takes the free half of the page', () => {
	expect(isArea(area)).toBe(true);
	expect(area).toMatchObject({ widget: AREA, x: 4, y: 0, w: 4, h: 2 });
});

describe('shownIn', () => {
	const shown = (...open: string[]) => shownIn(page.items[1], open)?.widget;

	it('shows the widget of the program that was used last', () => {
		expect(shown('wow.exe')).toBe('wow-menu');
		expect(shown('jptrad.exe', 'wow.exe')).toBe('jp-trad');
	});
	it('shows the other widget without a program of the area', () => {
		expect(shown()).toBe('media');
		expect(shown('notepad.exe')).toBe('media');
	});
	it('shows nothing in an empty area', () => {
		expect(shownIn(bare.items[1], [])).toBeUndefined();
	});
	it('changes nothing for a program whose widget is not picked yet', () => {
		const later = setAreaWidget(page, area.id, '', wow);
		expect(shownIn(later.items[1], ['wow.exe'])?.widget).toBe('media');
	});
});

describe('setAreaWidget', () => {
	it('gives another widget a new id and keeps its program', () => {
		const next = setAreaWidget(page, area.id, 'todo', wow).items[1].contexts!;
		expect(next.map((c) => c.widget)).toEqual(['media', 'todo', 'jp-trad']);
		expect(next[1].program).toEqual(wow);
		expect(next[1].id).not.toBe(contexts[1].id);
	});
	it('keeps the settings when the widget is the same', () => {
		expect(setAreaWidget(page, area.id, 'wow-menu', wow)).toEqual(page);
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
