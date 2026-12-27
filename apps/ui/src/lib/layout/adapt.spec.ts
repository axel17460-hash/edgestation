import { describe, expect, it } from 'vitest';
import type { WidgetManifest } from '#lib/widgets/types.ts';
import { adapt, guestsOf, traitsOf, type Unit } from './adapt';
import type { Page, Placement, Rect, Space } from './types';

const grid = { cols: 8, rows: 2 };
type Man = Partial<WidgetManifest>;
const size = (w: number, h: number) => ({ w, h });
/** Real widgets and invented ones. The letters name them in the drawings. */
const M: Record<string, Man> = {
	C: { size: size(2, 2), adapt: { least: size(1, 2) } }, // a call
	M: { size: size(2, 1) }, // music
	L: { size: size(2, 1) }, // app keys
	J: { size: size(4, 1) }, // words
	B: { size: size(2, 2) }, // game menus
	T: { size: size(2, 2) }, // to-do
	U: { size: size(3, 2), permissions: ['webview'] }, // a web page
	W: { size: size(2, 2), adapt: { least: size(2, 2), best: size(3, 2) } }, // words of a video
	V: { size: size(4, 2), adapt: { ratio: 16 / 9 } }, // a video
	D: { size: size(2, 1), adapt: { least: size(1, 1), best: size(3, 2) } } // a download
};
const HOME: Record<string, Rect> = {
	C: { x: 0, y: 0, w: 2, h: 2 },
	M: { x: 2, y: 0, w: 2, h: 1 },
	L: { x: 2, y: 1, w: 2, h: 1 },
	J: { x: 4, y: 0, w: 3, h: 2 },
	B: { x: 7, y: 0, w: 1, h: 2 }
};

/**
 * The page as text, one letter for each cell. `shown` lists the widgets: a small letter is a calm
 * one, a capital has news. The later in the list, the later it was used.
 */
function draw(
	shown: string,
	{
		on = HOME,
		spaces = {} as Record<string, Space>,
		stands = { W: 'J' } as Record<string, string>
	} = {}
) {
	const units = [...shown].map((letter, rank): Unit => {
		const id = letter.toUpperCase();
		const place = on[id] ?? on[stands[id]];
		return {
			...traitsOf(M[id]),
			...(place ?? { x: 0, y: 0, w: 1, h: 1 }),
			...{ id, rank, live: letter === id, space: spaces[id] },
			guest: on[id] ? undefined : place ? { for: stands[id] } : 'alone'
		};
	});
	const cells = [...Array(grid.rows)].map(() => Array(grid.cols).fill('.'));
	for (const [id, { x, y, w, h }] of adapt(
		grid,
		Object.entries(on).map(([id, rect]) => ({ id, ...rect })),
		units,
		() => 4
	)) {
		for (let r = y; r < y + h; r++) {
			for (let c = x; c < x + w; c++) {
				if (cells[r][c] !== '.') throw new Error(`Two widgets at ${c}, ${r}`);
				cells[r][c] = id;
			}
		}
	}
	return cells.map((row) => row.join(''));
}

describe('at rest', () => {
	const home = ['CCMMJJJB', 'CCLLJJJB'];
	it('is the layout of the user, also with widgets that have nothing to show', () => {
		for (const shown of ['cmljb', 'ljb', 'CMljb', 'Mlb', '']) expect(draw(shown)).toEqual(home);
	});
	it('puts a stand-in in the place of the other', () => {
		expect(draw('CMlbW')).toEqual(['CCMMWWWB', 'CCLLWWWB']);
	});
	it('keeps the cells that the user left empty', () => {
		const on = { ...HOME, C: { x: 0, y: 0, w: 1, h: 2 } };
		expect(draw('ljb', { on })).toEqual(['C.MMJJJB', 'C.LLJJJB']);
		// They are the first to go when something needs room.
		expect(draw('lbWV', { on })).toEqual(['WWWVVVVB', 'WWWVVVVL']);
	});
	it('comes back when what went on is over', () => {
		expect(draw('lbV')).not.toEqual(home);
		expect(draw('lb')).toEqual(home);
	});
});

describe('around what goes on', () => {
	it('gives a video and its words most of the page, and the calm ones get small', () => {
		expect(draw('lbWV')).toEqual(['WWWVVVVB', 'WWWVVVVL']);
	});
	it('makes room for what comes next, and the video stays', () => {
		expect(draw('lbWVC')).toEqual(['CWWVVVVB', 'CWWVVVVL']);
		expect(draw('lbWVM')).toEqual(['MWWVVVVB', 'MWWVVVVL']);
	});
	it('keeps what has news before calm ones, of which the last used stays', () => {
		expect(draw('lbWVCM')).toEqual(['CWWVVVVB', 'CWWVVVVM']);
		expect(draw('blWVCM')).toEqual(['CMWWVVVV', 'CLWWVVVV']);
	});
	it('keeps the calm widget that likes the space most beside a video', () => {
		expect(draw('ljbV')).toEqual(['JJJVVVVB', 'JJJVVVVL']);
	});
	it('works for widgets that nobody thought of', () => {
		const on = {
			T: { x: 0, y: 0, w: 2, h: 2 },
			U: { x: 2, y: 0, w: 4, h: 2 },
			L: { x: 6, y: 0, w: 2, h: 2 }
		};
		// A download comes to a page with a to-do list, a web page and app keys.
		expect(draw('tulD', { on })).toEqual(['TUUUDDDL', 'TUUUDDDL']);
	});
	it('fills a page with few widgets or none', () => {
		expect(draw('lV', { on: { L: { x: 0, y: 0, w: 2, h: 2 } } })).toEqual(
			['VVVVLLLL', 'VVVVLLLL'].map((r) => [...r].reverse().join(''))
		);
		expect(draw('V', { on: {} })).toEqual(['VVVVVVVV', 'VVVVVVVV']);
	});
});

describe('what the user sets by hand', () => {
	it('keeps a widget at its size', () => {
		expect(draw('lbWV', { spaces: { L: 'keep' } })).toEqual(['WWVVVVLL', 'WWVVVVBB']);
		const cells = draw('lbWV', { spaces: { B: 'keep' } });
		expect(cells).toEqual(['LWWVVVVB', 'LWWVVVVB']);
	});
	it('keeps a widget small', () => {
		expect(
			draw('lbWV', { spaces: { W: 'small' } })
				.join('')
				.match(/W/g)
		).toHaveLength(4);
	});
	it('lets a widget go first', () => {
		expect(draw('lbWVC', { spaces: { C: 'first' } })).toEqual(['CCWWVVVV', 'CCWWVVVV']);
		expect(draw('ljbVC', { spaces: { C: 'first' } })).toEqual(['CCVVVVJJ', 'CCVVVVBB']);
	});
});

describe('guestsOf', () => {
	const jp: Placement = { ...HOME.J, id: 'j', widget: 'jp', settings: { code: '1' } };
	const page: Page = { id: 'home', name: 'Home', ...grid, items: [jp] };
	const installed = [
		{ id: 'jp' },
		{ id: 'words', adapt: { arrives: true, replaces: ['jp'] } },
		{ id: 'video', adapt: { arrives: true } }
	];
	it('brings the widgets that can come, with the settings of the one they stand in for', () => {
		expect(guestsOf(page, installed)).toMatchObject([
			{ id: 'home-words', widget: 'words', settings: { code: '1' } },
			{ id: 'home-video', widget: 'video' }
		]);
	});
	it('brings none that the page has, or that the user keeps away', () => {
		const own = { ...page, items: [{ ...jp, widget: 'video' }] };
		expect(guestsOf(own, installed).map(({ widget }) => widget)).toEqual(['words']);
		const never = { ...page, spaces: { 'home-video': 'never' as const } };
		expect(guestsOf(never, installed).map(({ widget }) => widget)).toEqual(['words']);
	});
});
