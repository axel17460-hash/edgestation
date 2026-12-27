import { expect, it } from 'vitest';
import type { Page } from './types';
import { upgradePages } from './upgrade';

const cell = { x: 0, y: 0, w: 1, h: 1 };
const wow = { file: 'wow.exe', name: 'World of Warcraft' };
const pageWith = (...items: object[]) =>
	({ id: 'home', name: 'Home', cols: 8, rows: 2, items }) as Page;
const upgraded = (...items: object[]) => upgradePages([pageWith(...items)])[0];
const area = { id: 'area', widget: '@contextual', x: 7, y: 0, w: 1, h: 2 };

it('leaves a page without areas as it is, but it adapts no more', () => {
	const page = pageWith({ id: 'a', widget: 'clock', ...cell });
	expect(upgradePages([{ ...page, adapts: true, spaces: { a: 'keep' } } as Page])).toEqual([page]);
});

it('makes a swap of each program of an area', () => {
	const page = upgraded({
		...area,
		contexts: [
			{ ...cell, id: 'menus', widget: 'wow-menu', program: wow, settings: { side: 'left' } },
			{ ...cell, id: 'mixer', widget: 'mixer', settings: { a: 'b' } }
		],
		below: [{ ...cell, id: 'todo', widget: 'todo' }]
	});
	const place = { x: 7, y: 0, w: 1, h: 2 };
	expect(page.items).toEqual([
		{
			...{ id: 'mixer', widget: 'mixer', settings: { a: 'b' }, ...place },
			below: [{ ...cell, id: 'todo', widget: 'todo' }]
		}
	]);
	expect(page.swaps).toEqual([
		{
			...{ id: 'swap-menus', when: { program: wow }, takes: ['mixer'] },
			puts: [{ id: 'menus', widget: 'wow-menu', settings: { side: 'left' }, ...place }]
		}
	]);
	// Saved again, it does not change.
	expect(upgradePages([page])).toEqual([page]);
});

it('keeps the cells of an area free without a widget for the rest of the time', () => {
	const page = upgraded({
		...area,
		contexts: [{ ...cell, id: 'call', widget: 'voice', whenBusy: true }]
	});
	expect(page.items).toEqual([]);
	expect(page.swaps).toMatchObject([
		{ when: { widget: 'voice' }, takes: [], puts: [{ id: 'home-voice', x: 7, w: 1, h: 2 }] }
	]);
});

it('shows the first widget to swipe to in an area without another one', () => {
	const page = upgraded({
		...area,
		contexts: [{ ...cell, id: 'a', widget: 'a', swipe: true }],
		below: [{ ...cell, id: 'b', widget: 'b' }]
	});
	expect(page.items).toMatchObject([{ id: 'b', x: 7, h: 2, below: [{ id: 'a' }] }]);
});
