import { isFree, MAX_COLS, MAX_ROWS, overlaps } from './grid';
import type { GridSize, Page, Placement, Rect } from './types';

/**
 * Where the widgets of a page go while the user arranges it with a finger. Widgets never overlap:
 * the others make room. A block that finds no room is not in the list that comes back, and the user
 * decides where it goes. Each function returns a new list and leaves the old one as it is.
 */
type Block = Rect & { id: string };
export type Edge = 'left' | 'right' | 'top' | 'bottom';

/** A block that makes room does not get smaller than this. The user can make one smaller. */
const minCols = ({ cols }: GridSize) => (cols > 8 ? 2 : 1);
const minRows = ({ rows }: GridSize) => (rows > 3 ? 2 : 1);

/**
 * The page with cells of half the size, if it has large ones. The widgets stay where they are, and
 * can then move and grow in smaller steps.
 */
export function finer<T extends Pick<Page, 'cols' | 'rows' | 'items'>>(page: T): T {
	const { cols, rows, items } = page;
	if (cols * 2 > MAX_COLS || rows * 2 > MAX_ROWS) return page;
	const twice = (item: Placement) => ({
		...item,
		...{ x: item.x * 2, y: item.y * 2, w: item.w * 2, h: item.h * 2 }
	});
	return { ...page, cols: cols * 2, rows: rows * 2, items: items.map(twice) };
}

/** Turns the grid, so that each side of a block can move as if it were its right side. */
function turned({ cols, rows, ...rest }: GridSize, side: Edge) {
	const grid = { cols, rows, ...rest };
	const flip = <T extends Rect>(r: T): T => ({ ...r, x: cols - r.x - r.w });
	const lay = <T extends Rect>(r: T): T => ({ ...r, x: r.y, y: r.x, w: r.h, h: r.w });
	const same = <T extends Rect>(r: T): T => ({ ...r });
	const across = { max: cols, min: minCols(grid) };
	const down = { max: rows, min: minRows(grid) };
	switch (side) {
		case 'right':
			return { to: same, back: same, ...across };
		case 'left':
			return { to: flip, back: flip, ...across };
		case 'bottom':
			return { to: lay, back: lay, ...down };
		case 'top':
			return {
				to: <T extends Rect>(r: T): T => ({ ...lay(r), x: rows - r.y - r.h }),
				back: <T extends Rect>(r: T): T => ({ ...lay(r), y: rows - r.x - r.w }),
				...down
			};
	}
}

/** The blocks that touch the right side of `a` and lie along it. None if they leave a gap. */
function along<T extends Block>(blocks: T[], a: Rect): T[] {
	const next = blocks.filter((b) => b.x === a.x + a.w && b.y >= a.y && b.y + b.h <= a.y + a.h);
	return next.reduce((sum, b) => sum + b.h, 0) === a.h ? next : [];
}

/**
 * Moves one side of block `id` by `by` cells, out for more than 0. The blocks beside it shrink or
 * move on. Those that it covers when there is no more room drop out. With `share`, the side is a
 * line between two blocks, so the blocks beside it also grow with it.
 */
export function resize<T extends Block>(
	grid: GridSize,
	blocks: T[],
	id: string,
	side: Edge,
	by: number,
	share = false
): T[] {
	const { to, back, max, min } = turned(grid, side);
	const column = side === 'top' || side === 'bottom';
	const start = blocks.map(to);
	const old = start.find((b) => b.id === id);
	if (!old) return blocks;
	const d = Math.max(1 - old.w, Math.min(max - old.x - old.w, by));
	if (!d) return blocks;
	const next = share && d < 0 ? along(start, old) : [];
	const grown = { ...old, w: old.w + d };
	let others = start
		.filter((b) => b !== old)
		.map((b) => (next.includes(b) ? { ...b, x: b.x + d, w: b.w - d } : b));
	for (;;) {
		const all = [grown, ...others];
		// Four rows are few, so two widgets in a column can also share them as three and one.
		const pushed = push(all, max, min) ?? (column ? push(all, max, 1) : undefined);
		if (pushed) return pushed.map(back);
		const [out] = others.filter((b) => overlaps(b, grown)).sort((a, b) => a.x + a.w - b.x - b.w);
		others = others.filter((b) => b !== out);
	}
}

/** Pushes blocks to the right, away from the first one. Not set if they do not all fit. */
function push<T extends Block>(blocks: T[], max: number, min: number): T[] | undefined {
	const all = blocks.map((b) => ({ ...b }));
	const queue = [all[0]];
	for (let p = queue.shift(); p; p = queue.shift()) {
		for (const b of all) {
			if (b === p || !overlaps(b, p)) continue;
			const end = b.x + b.w;
			b.x = p.x + p.w;
			b.w = Math.max(Math.min(min, b.w), end - b.x);
			if (b.x + b.w > max) return;
			queue.push(b);
		}
	}
	return all;
}

/** The best free place for a block: as large as it was, and near to where it was. */
function freePlace(grid: GridSize, taken: Rect[], block: Rect): Rect | undefined {
	let best: Rect | undefined;
	let most = -Infinity;
	for (let w = Math.min(block.w, minCols(grid)); w <= block.w; w++) {
		for (let h = Math.min(block.h, minRows(grid)); h <= block.h; h++) {
			for (let x = 0; x + w <= grid.cols; x++) {
				for (let y = 0; y + h <= grid.rows; y++) {
					const rect = { x, y, w, h };
					if (!isFree(taken, rect)) continue;
					const score =
						w * h * 100 -
						Math.abs(x + w / 2 - block.x - block.w / 2) -
						Math.abs(y + h / 2 - block.y - block.h / 2);
					if (score <= most) continue;
					most = score;
					best = rect;
				}
			}
		}
	}
	return best;
}

/** Puts `block` at `x`, `y`. The blocks under it go to free places, or drop out. */
function put<T extends Block>(grid: GridSize, blocks: T[], block: T, x: number, y: number): T[] {
	const at = {
		...block,
		x: Math.max(0, Math.min(grid.cols - block.w, x)),
		y: Math.max(0, Math.min(grid.rows - block.h, y))
	};
	const others = blocks.filter((b) => b.id !== block.id);
	const out = [at, ...others.filter((b) => !overlaps(b, at))];
	const under = others.filter((b) => overlaps(b, at)).sort((a, b) => b.w * b.h - a.w * a.h);
	for (const b of under) {
		const free = freePlace(grid, out, b);
		if (free) out.push({ ...b, ...free });
	}
	return out;
}

/**
 * Moves `block` to the cell next to `x`, `y`, which can be parts of a cell. Its old place stays free
 * or goes to the blocks beside it, whichever keeps more of the others on the page.
 */
export function move<T extends Block>(
	grid: GridSize,
	blocks: T[],
	block: T,
	x: number,
	y: number
): T[] {
	const [col, row] = [Math.round(x), Math.round(y)];
	const stay = put(grid, blocks, block, col, row);
	if (!blocks.some(({ id }) => id === block.id)) return stay;
	const closed = put(grid, remove(grid, blocks, block.id), block, col, row);
	const worth = (list: T[]) =>
		list.length * grid.cols * grid.rows + list.reduce((sum, b) => sum + b.w * b.h, 0);
	return worth(closed) > worth(stay) ? closed : stay;
}

/** Takes block `id` away. The blocks along one of its sides fill the space. */
export function remove<T extends Block>(grid: GridSize, blocks: T[], id: string): T[] {
	for (const side of ['left', 'right', 'top', 'bottom'] as const) {
		const { to, back } = turned(grid, side);
		const all = blocks.map(to);
		const block = all.find((b) => b.id === id);
		const next = block ? along(all, block) : [];
		if (!block || !next.length) continue;
		for (const b of next) {
			b.x -= block.w;
			b.w += block.w;
		}
		return all.filter((b) => b !== block).map(back);
	}
	return blocks.filter((b) => b.id !== id);
}

/** Adds `block` in free space, else in a part of the largest block. Not set if there is no room. */
export function add<T extends Block>(grid: GridSize, blocks: T[], block: T): T[] | undefined {
	const free = freePlace(grid, blocks, block);
	if (free) return [...blocks, { ...block, ...free }];
	const large = [...blocks].sort((a, b) => b.w * b.h - a.w * a.h)[0];
	const { x, y, w, h } = large;
	const replace = (rect: Rect, mine: Rect) => [
		...blocks.map((b) => (b === large ? { ...b, ...rect } : b)),
		{ ...block, ...mine }
	];
	if (w >= 2 * minCols(grid)) {
		const mine = Math.max(minCols(grid), Math.min(block.w, Math.floor(w / 2)));
		return replace({ x, y, w: w - mine, h }, { x: x + w - mine, y, w: mine, h });
	}
	if (h >= 2 * minRows(grid)) {
		const mine = Math.max(minRows(grid), Math.min(block.h, Math.floor(h / 2)));
		return replace({ x, y, w, h: h - mine }, { x, y: y + h - mine, w, h: mine });
	}
}

/** The largest free place around cell `x`, `y`. Not set if the cell is not free. */
export function freeAround(
	{ cols, rows }: GridSize,
	taken: Rect[],
	x: number,
	y: number
): Rect | undefined {
	let best: Rect | undefined;
	for (let left = 0; left <= x; left++) {
		for (let top = 0; top <= y; top++) {
			for (let right = x + 1; right <= cols; right++) {
				for (let bottom = y + 1; bottom <= rows; bottom++) {
					const rect = { x: left, y: top, w: right - left, h: bottom - top };
					if (best && rect.w * rect.h <= best.w * best.h) continue;
					if (isFree(taken, rect)) best = rect;
				}
			}
		}
	}
	return best;
}

/** One place for all of `spots` if they make a rectangle together, else the spots themselves. */
export function joined(spots: Rect[]): Rect[] {
	if (spots.length < 2) return spots;
	const x = Math.min(...spots.map((s) => s.x));
	const y = Math.min(...spots.map((s) => s.y));
	const w = Math.max(...spots.map((s) => s.x + s.w)) - x;
	const h = Math.max(...spots.map((s) => s.y + s.h)) - y;
	const full = spots.reduce((sum, s) => sum + s.w * s.h, 0) === w * h;
	return full ? [{ x, y, w, h }] : spots;
}

/** Puts `block` in the whole of `spot`. What was there drops out. */
export const fill = <T extends Block>(blocks: T[], block: T, spot: Rect): T[] => [
	...blocks.filter((b) => !overlaps(b, spot)),
	{ ...block, x: spot.x, y: spot.y, w: spot.w, h: spot.h }
];

/** This near to a side of a block, as a part of its size, a new block goes beside it. */
const BESIDE = 0.25;

/**
 * Drops a new block at `x`, `y`, which can be parts of a cell. It takes the whole of the free place
 * there. On a block, it takes its place, or a part of it when it is near to a side. No other block
 * moves, so that the user always knows what a drop does.
 */
export function drop<T extends Block>(
	grid: GridSize,
	blocks: T[],
	block: T,
	x: number,
	y: number
): T[] {
	const at = {
		x: Math.max(0, Math.min(grid.cols - 1, Math.floor(x))),
		y: Math.max(0, Math.min(grid.rows - 1, Math.floor(y)))
	};
	const under = blocks.find((b) => overlaps(b, { ...at, w: 1, h: 1 }));
	if (!under) {
		const free = freeAround(grid, blocks, at.x, at.y);
		return free ? fill(blocks, block, free) : blocks;
	}
	const sides: { side: Edge; near: number }[] = [];
	const [u, v] = [(x - under.x) / under.w, (y - under.y) / under.h];
	if (under.w >= 2 * minCols(grid)) {
		sides.push({ side: 'left', near: u }, { side: 'right', near: 1 - u });
	}
	if (under.h >= 2 * minRows(grid)) {
		sides.push({ side: 'top', near: v }, { side: 'bottom', near: 1 - v });
	}
	const nearest = sides.sort((a, b) => a.near - b.near)[0];
	if (!nearest || nearest.near > BESIDE) return fill(blocks, block, under);
	const { side } = nearest;
	const { to, back, min } = turned(grid, side);
	const old = to(under);
	const mine = Math.max(min, Math.min(to(block).w, Math.floor(old.w / 2)));
	const kept = back({ ...old, w: old.w - mine });
	const { x: left, y: top, w, h } = back({ ...old, x: old.x + old.w - mine, w: mine });
	return [
		...blocks.map((b) => (b === under ? kept : b)),
		{ ...block, ...{ x: left, y: top, w, h } }
	];
}

/** A line that the user can pull: one side of a block. `length` is in cells, along the line. */
export interface Grip {
	id: string;
	side: Edge;
	x: number;
	y: number;
	length: number;
}

/**
 * The lines to pull, one between two blocks and one at each free side. The outer sides of the page
 * have none. Where one block meets several, the line belongs to the longer side, so that all of
 * them move with it.
 */
export function gripsOf(grid: GridSize, blocks: Block[]): Grip[] {
	const grips = new Map<string, Grip>();
	const offer = (grip: Grip) => {
		const upright = grip.side === 'left' || grip.side === 'right';
		const spot = [upright, grip.x, grip.y, grip.length].join();
		if (!grips.has(spot)) grips.set(spot, grip);
	};
	for (const side of ['right', 'left', 'bottom', 'top'] as const) {
		const { to, max } = turned(grid, side);
		const all = blocks.map(to);
		all.forEach((a, i) => {
			if (a.x + a.w >= max) return;
			const next = all.filter((b) => b.x === a.x + a.w && b.y < a.y + a.h && a.y < b.y + b.h);
			if (next.some((b) => b.h > a.h)) return;
			const { id, x, y, w, h } = blocks[i];
			offer({
				...{ id, side },
				x: side === 'right' ? x + w : x,
				y: side === 'bottom' ? y + h : y,
				length: side === 'left' || side === 'right' ? h : w
			});
		});
	}
	return [...grips.values()];
}
