import { isFree, MAX_COLS, MAX_ROWS, overlaps } from './grid';
import type { GridSize, Page, Placement, Rect } from './types';

/**
 * Where the widgets of a page go while the user arranges it with a finger. Widgets never overlap:
 * the others make room. Each function returns a new list and leaves the old one as it is.
 */
type Block = Rect & { id: string };
export type Edge = 'left' | 'right' | 'top' | 'bottom';

/** A block is not made smaller than this, so that it stays useful and easy to touch. */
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
 * Moves one side of block `id` by `by` cells, out for more than 0. The blocks beside it shrink,
 * move on, or grow with it. It moves less far if there is no room.
 */
export function resize<T extends Block>(
	grid: GridSize,
	blocks: T[],
	id: string,
	side: Edge,
	by: number
): T[] {
	const { to, back, max, min } = turned(grid, side);
	for (let d = by; d !== 0; d -= Math.sign(d)) {
		const all = blocks.map(to);
		const block = all.find((b) => b.id === id);
		if (!block) break;
		if ((d < 0 && block.w + d < min) || block.x + block.w + d > max) continue;
		const next = d < 0 ? along(all, block) : [];
		block.w += d;
		for (const b of next) {
			b.x += d;
			b.w -= d;
		}
		const queue = [block];
		let fits = true;
		for (let p = queue.shift(); p && fits; p = queue.shift()) {
			for (const b of all) {
				if (b === p || !overlaps(b, p)) continue;
				const end = b.x + b.w;
				b.x = p.x + p.w;
				b.w = Math.max(Math.min(min, b.w), end - b.x);
				if (b.x + b.w > max) fits = false;
				queue.push(b);
			}
		}
		if (fits) return all.map(back);
	}
	return blocks;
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

/** Puts `block` at `x`, `y`. The blocks under it go elsewhere. Not set if they find no place. */
function put<T extends Block>(
	grid: GridSize,
	blocks: T[],
	block: T,
	x: number,
	y: number
): T[] | undefined {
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
		if (!free) return;
		out.push({ ...b, ...free });
	}
	return out;
}

/**
 * Moves `block` near to `x`, `y`, which can be parts of a cell. It can be a new one. Of the places
 * next to the finger, it takes the one that leaves the fewest holes, so that no other block has to
 * go far away for one cell. Not set if the others find no place.
 */
export function move<T extends Block>(
	grid: GridSize,
	blocks: T[],
	block: T,
	x: number,
	y: number
): T[] | undefined {
	const own = blocks.some(({ id }) => id === block.id);
	const starts = own ? [blocks, [...remove(grid, blocks, block.id), block]] : [blocks];
	let best: T[] | undefined;
	let most = -Infinity;
	starts.forEach((start, i) => {
		for (const dx of [-1, 0, 1]) {
			const out = put(grid, start, block, Math.round(x) + dx, Math.round(y));
			if (!out) continue;
			const score =
				out.reduce((sum, b) => sum + b.w * b.h, 0) -
				Math.abs(out[0].x - x) -
				Math.abs(out[0].y - y) -
				i / 2;
			if (score <= most) continue;
			most = score;
			best = out;
		}
	});
	return best;
}

/** Like `move`, for a new block. It comes in smaller if the page is too full for it. */
export function moveIn<T extends Block>(
	grid: GridSize,
	blocks: T[],
	block: T,
	x: number,
	y: number
): T[] | undefined {
	for (let w = block.w; w >= Math.min(block.w, minCols(grid)); w--) {
		for (let h = block.h; h >= Math.min(block.h, minRows(grid)); h--) {
			const out = move(
				grid,
				blocks,
				{ ...block, w, h },
				x + (block.w - w) / 2,
				y + (block.h - h) / 2
			);
			if (out) return out;
		}
	}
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
