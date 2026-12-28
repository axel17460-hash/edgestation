import { expect, it } from 'vitest';
import type { Page } from './types';
import { copiesIn, upgradePages } from './upgrade';

const cell = { x: 0, y: 0, w: 1, h: 1 };
const wow = { file: 'wow.exe', name: 'World of Warcraft' };
const pageWith = (...items: object[]) =>
	({ id: 'home', name: 'Home', cols: 8, rows: 2, items }) as Page;
const upgraded = (...items: object[]) => upgradePages([pageWith(...items)]);
const area = { id: 'area', widget: '@contextual', x: 7, y: 0, w: 1, h: 2 };
const place = { x: 7, y: 0, w: 1, h: 2 };

it('leaves a page without areas as it is, but it adapts no more', () => {
	const page = pageWith({ id: 'a', widget: 'clock', ...cell });
	expect(upgradePages([{ ...page, adapts: true, spaces: { a: 'keep' } } as Page])).toEqual([page]);
});

it('makes a page of each program of an area', () => {
	const pages = upgraded(
		{ id: 'clock', widget: 'clock', ...cell },
		{
			...area,
			contexts: [
				{ ...cell, id: 'menus', widget: 'wow-menu', program: wow, settings: { side: 'left' } },
				{ ...cell, id: 'mixer', widget: 'mixer', settings: { a: 'b' } }
			],
			below: [{ ...cell, id: 'todo', widget: 'todo' }]
		}
	);
	expect(pages).toEqual([
		{
			...pageWith(
				{ id: 'clock', widget: 'clock', ...cell },
				{
					...{ id: 'mixer', widget: 'mixer', settings: { a: 'b' }, ...place },
					below: [{ ...cell, id: 'todo', widget: 'todo' }]
				}
			)
		},
		{
			...{ id: 'home-menus', name: 'World of Warcraft', cols: 8, rows: 2 },
			items: [
				{ id: 'home-menus-clock', widget: 'clock', ...cell },
				{ id: 'home-menus-menus', widget: 'wow-menu', settings: { side: 'left' }, ...place }
			],
			programs: [wow],
			moments: []
		}
	]);
	expect(copiesIn(pages)).toEqual([
		['clock', 'home-menus-clock'],
		['menus', 'home-menus-menus']
	]);
	// Saved again, it does not change.
	expect(upgradePages(pages)).toEqual(pages);
});

it('makes a page of a swap, without what it covered', () => {
	const page = {
		...pageWith(
			{ id: 'a', widget: 'clock', ...cell },
			{ id: 'b', widget: 'todo', ...cell, x: 1 },
			{ id: 'c', widget: 'mixer', ...cell, x: 2 }
		),
		swaps: [
			{
				...{ id: 's', when: { widget: 'voice' }, takes: ['a'] },
				puts: [{ id: 'v', widget: 'voice', ...cell, w: 2 }]
			}
		]
	};
	const [first, second] = upgradePages([page as Page]);
	expect(first).not.toHaveProperty('swaps');
	expect(first.items).toHaveLength(3);
	expect(second).toMatchObject({ name: 'Home 2', programs: [], moments: ['voice'] });
	expect(second.items.map(({ widget }) => widget)).toEqual(['mixer', 'voice']);
});

it('shows the first widget to swipe to in an area without another one', () => {
	const [page] = upgraded({
		...area,
		contexts: [{ ...cell, id: 'a', widget: 'a', swipe: true }],
		below: [{ ...cell, id: 'b', widget: 'b' }]
	});
	expect(page.items).toMatchObject([{ id: 'b', x: 7, h: 2, below: [{ id: 'a' }] }]);
});

it('links a page with a place for the video to it, until the user says no', () => {
	const video = { ...pageWith({ id: 'v', widget: 'floating-video', ...cell }), id: 'video' };
	const home = pageWith();
	expect(upgradePages([home, video])[1].moments).toEqual(['floating-video']);
	expect(upgradePages([home, { ...video, moments: [] }])[1].moments).toEqual([]);
	expect(upgradePages([video])[0].moments).toBeUndefined();
});
