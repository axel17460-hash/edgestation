import { describe, expect, it } from 'vitest';
import {
	add,
	drop,
	fill,
	finer,
	freeAround,
	gripsOf,
	joined,
	move,
	remove,
	resize,
	type Edge
} from './arrange';
import { overlaps } from './grid';
import type { Rect } from './types';

const GRID = { cols: 16, rows: 4 };
type Block = Rect & { id: string };
const block = (id: string, x: number, y: number, w: number, h: number): Block => ({
	...{ id, x, y, w, h }
});
const places = (blocks: Block[] | undefined) =>
	Object.fromEntries((blocks ?? []).map(({ id, x, y, w, h }) => [id, [x, y, w, h].join()]));

const PAGE = [
	block('mixer', 0, 0, 2, 4),
	block('call', 2, 0, 4, 4),
	block('media', 6, 0, 2, 2),
	block('apps', 6, 2, 2, 2),
	block('words', 8, 0, 6, 4),
	block('clock', 14, 0, 2, 4)
];

describe('resize', () => {
	it('gives the space to all blocks beside it', () => {
		expect(places(resize(GRID, PAGE, 'call', 'right', -2, true))).toMatchObject({
			...{ call: '2,0,2,4', media: '4,0,4,2', apps: '4,2,4,2', words: '8,0,6,4' }
		});
	});
	it('makes the next block smaller, then moves it', () => {
		expect(places(resize(GRID, PAGE, 'call', 'right', 1))).toMatchObject({
			...{ call: '2,0,5,4', media: '7,0,2,2', apps: '7,2,2,2', words: '9,0,5,4' }
		});
	});
	it('drops the blocks that it covers when there is no more room', () => {
		expect(places(resize(GRID, PAGE, 'call', 'right', 5))).toMatchObject({
			...{ call: '2,0,9,4', words: '11,0,3,4', clock: '14,0,2,4', mixer: '0,0,2,4' }
		});
		expect(places(resize(GRID, PAGE, 'call', 'right', 14))).toEqual({
			...{ mixer: '0,0,2,4', call: '2,0,14,4' }
		});
	});
	it('leaves the space free when the side is not shared', () => {
		expect(places(resize(GRID, PAGE, 'call', 'left', -2))).toEqual({
			...places(PAGE),
			call: '4,0,2,4'
		});
		expect(places(resize(GRID, PAGE, 'mixer', 'top', -3))).toEqual({
			...places(PAGE),
			mixer: '0,3,2,1'
		});
	});
	it('works up and down', () => {
		expect(places(resize(GRID, PAGE, 'media', 'bottom', 1))).toEqual({
			...{ ...places(PAGE), media: '6,0,2,3', apps: '6,3,2,1' }
		});
		expect(places(resize(GRID, PAGE, 'media', 'bottom', 2))).not.toHaveProperty('apps');
		const tall = finer({ cols: 8, rows: 4, items: [] });
		const two = [block('a', 0, 0, 4, 4), block('b', 0, 4, 4, 4)];
		expect(places(resize(tall, two, 'b', 'top', 1))).toEqual({ a: '0,0,4,3', b: '0,3,4,5' });
	});
});

it('moves a block, and the others make room', () => {
	const next = move(GRID, PAGE, PAGE[5], 1.8, 0.1);
	expect(places(next)).toMatchObject({ clock: '2,0,2,4' });
	expect(next).toHaveLength(6);
	// It goes to the cell under the finger, also when a widget finds no place then.
	for (let x = 0; x <= 14; x++) {
		expect(places(move(GRID, PAGE, PAGE[5], x, 0)).clock).toBe(`${x},0,2,4`);
	}
	expect(places(move(GRID, PAGE, PAGE[4], 0, 0)).words).toBe('0,0,6,4');
});
it('fills the space of a block that leaves', () => {
	expect(places(remove(GRID, PAGE, 'media'))).toMatchObject({ apps: '6,0,2,4' });
	expect(places(remove(GRID, PAGE, 'clock'))).toMatchObject({ words: '8,0,8,4' });
});
it('adds a block in free space, else beside the largest one', () => {
	const some = PAGE.slice(0, 2);
	expect(places(add(GRID, some, block('new', 0, 0, 4, 4)))).toMatchObject({ new: '6,0,4,4' });
	expect(places(add(GRID, PAGE, block('new', 0, 0, 4, 4)))).toMatchObject({
		...{ words: '8,0,3,4', new: '11,0,3,4' }
	});
	const full = Array.from({ length: 8 }, (_, i) => block(`${i}`, i * 2, 0, 2, 2));
	const all = [...full, ...full.map((b) => ({ ...b, id: `b${b.id}`, y: 2 }))];
	expect(add(GRID, all, block('new', 0, 0, 2, 2))).toBeUndefined();
});

describe('drop', () => {
	const NEW = block('new', 0, 0, 4, 4);
	it('takes the place of the block under the finger, and moves no other', () => {
		expect(places(drop(GRID, PAGE, NEW, 11, 2))).toEqual({
			...places(PAGE.filter(({ id }) => id !== 'words')),
			new: '8,0,6,4'
		});
	});
	it('goes beside a block when it is near to a side', () => {
		const near = (x: number, y: number) => places(drop(GRID, PAGE, NEW, x, y));
		expect(near(8.2, 2)).toEqual({ ...places(PAGE), new: '8,0,3,4', words: '11,0,3,4' });
		expect(near(13.8, 2)).toEqual({ ...places(PAGE), new: '11,0,3,4', words: '8,0,3,4' });
		expect(near(11, 0.1)).toEqual({ ...places(PAGE), new: '8,0,6,2', words: '8,2,6,2' });
		expect(near(11, 3.9)).toEqual({ ...places(PAGE), new: '8,2,6,2', words: '8,0,6,2' });
	});
	it('takes the place of a block that is too small to share', () => {
		expect(places(drop(GRID, PAGE, NEW, 6.1, 0.1))).toMatchObject({ new: '6,0,2,2' });
	});
	it('takes all of a free place', () => {
		const some = PAGE.filter(({ id }) => id !== 'words');
		expect(places(drop(GRID, some, NEW, 9, 1))).toEqual({ ...places(some), new: '8,0,6,4' });
	});
});

describe('picked places', () => {
	it('are one when they make a rectangle', () => {
		expect(joined([PAGE[2], PAGE[3]])).toEqual([{ x: 6, y: 0, w: 2, h: 4 }]);
		expect(joined([PAGE[1], PAGE[2]])).toEqual([PAGE[1], PAGE[2]]);
		expect(joined([PAGE[0], PAGE[5]])).toEqual([PAGE[0], PAGE[5]]);
	});
	it('are filled by one block', () => {
		const next = places(fill(PAGE, block('new', 0, 0, 1, 1), { x: 6, y: 0, w: 2, h: 4 }));
		expect(next).toMatchObject({ new: '6,0,2,4', call: '2,0,4,4' });
		expect(Object.keys(next)).toHaveLength(5);
	});
	it('can be free space', () => {
		expect(freeAround(GRID, PAGE.slice(0, 5), 15, 3)).toEqual({ x: 14, y: 0, w: 2, h: 4 });
		expect(freeAround(GRID, PAGE, 15, 3)).toBeUndefined();
	});
});

it('has one line between two blocks, and none at the outer sides', () => {
	const grips = gripsOf(GRID, PAGE).map(({ side, x, y }) => `${side} ${x},${y}`);
	expect(grips.sort()).toEqual([
		...['bottom 6,2', 'left 8,0', 'right 14,0', 'right 2,0', 'right 6,0']
	]);
});

it('makes cells of half the size once', () => {
	const item = { id: 'a', widget: 'a', x: 3, y: 1, w: 2, h: 1 };
	const page = finer({ cols: 8, rows: 2, items: [item] });
	expect(page).toEqual({ cols: 16, rows: 4, items: [{ ...item, x: 6, y: 2, w: 4, h: 2 }] });
	expect(finer(page)).toBe(page);
});

it('never lets blocks overlap or leave the page', () => {
	let seed = 7;
	const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
	let blocks = PAGE;
	for (let i = 0; i < 3000; i++) {
		const { id } = blocks[random(blocks.length)];
		const side = (['left', 'right', 'top', 'bottom'] as Edge[])[random(4)];
		const does = random(8);
		if (does < 4) blocks = resize(GRID, blocks, id, side, random(9) - 4, i % 2 > 0);
		else if (does < 6) {
			const one = blocks.find((b) => b.id === id)!;
			blocks = move(GRID, blocks, one, random(160) / 10, random(40) / 10);
		} else if (does === 6 && blocks.length > 2) blocks = remove(GRID, blocks, id);
		else if (i % 2)
			blocks = drop(GRID, blocks, block(`n${i}`, 0, 0, 4, 4), random(160) / 10, random(40) / 10);
		else blocks = add(GRID, blocks, block(`n${i}`, 0, 0, 2 + random(4), 2 + random(3))) ?? blocks;
		for (const [k, a] of blocks.entries()) {
			expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= 16 && a.y + a.h <= 4).toBe(true);
			expect(a.w >= 1 && a.h >= 1).toBe(true);
			expect(blocks.slice(k + 1).some((b) => overlaps(a, b))).toBe(false);
		}
	}
});
