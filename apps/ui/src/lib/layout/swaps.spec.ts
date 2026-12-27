import { describe as group, expect, it } from 'vitest';
import type { WidgetManifest } from '#lib/widgets/types.ts';
import { movePlacements, removePlacement } from './pages';
import {
	arrange,
	describe,
	leaving,
	newPut,
	ownPuts,
	removeSwap,
	saveSwap,
	show,
	watchersOf
} from './swaps';
import type { Page, Placement, Swap } from './types';

const at = (id: string, x: number, y: number, w: number, h: number): Placement => ({
	...{ id, widget: id, x, y, w, h }
});
/** A page with a free column between two widgets. */
const page: Page = {
	...{ id: 'home', name: 'Home', cols: 8, rows: 2 },
	items: [
		at('voice', 0, 0, 1, 2),
		at('media', 2, 0, 2, 1),
		at('launcher', 2, 1, 2, 1),
		at('jp', 4, 0, 3, 2),
		at('mixer', 7, 0, 1, 2)
	]
};
const manifests = new Map<string, Partial<WidgetManifest>>([
	['video', { name: 'Video', idle: true, adapt: { arrives: true, when: 'a video plays' } }],
	['vocab', { name: 'Vocab', idle: true, adapt: { arrives: true, replaces: ['jp'] } }],
	['voice', { name: 'Voice', idle: true }],
	['clock', { name: 'Clock' }]
]);
const swap = (id: string, takes: string[], ...puts: Placement[]): Swap => ({
	...{ id, when: { widget: id }, takes, puts }
});
const video = swap('video', ['voice', 'media', 'launcher'], at('v', 0, 0, 4, 2));
const both = swap('both', video.takes, at('v', 0, 0, 3, 2), at('vocab', 3, 0, 1, 2));
const wow = swap('wow', ['mixer'], at('menus', 7, 0, 1, 2));
const shown = (...on: Swap[]) => [...show(page, on).places.keys()].sort().join(' ');

group('show', () => {
	it('shows the page as it is while nothing goes on', () => {
		expect(shown()).toBe('jp launcher media mixer voice');
	});
	it('lets the chosen widgets make way', () => {
		expect(shown(video)).toBe('jp mixer v');
		expect(shown(both)).toBe('jp mixer v vocab');
	});
	it('shows two swaps in different places', () => {
		expect(shown(wow, video)).toBe('jp menus v');
	});
	it('gives a shared place to the last one that started, whole', () => {
		const game = swap('game', ['launcher'], at('map', 2, 1, 2, 1));
		expect(shown(game, video)).toBe('jp map media mixer voice');
		expect(shown(video, game)).toBe('jp mixer v');
	});
	it('prefers a swap that shows the same and more', () => {
		expect(show(page, [video, both]).swaps).toEqual([both]);
		expect(show(page, [both, video]).swaps).toEqual([both]);
	});
	it('lets a widget that the new ones cover leave too', () => {
		const wide = swap('wide', ['voice'], at('v', 0, 0, 3, 2));
		expect(shown(wide)).toBe('jp mixer v');
		expect(leaving(page, wide).map(({ id }) => id)).toEqual(['voice', 'media', 'launcher']);
	});
	it('moves a widget of the page', () => {
		const small = swap('s', ['voice', 'media'], at('media', 0, 0, 1, 2), at('v', 2, 0, 2, 1));
		expect(show(page, [small]).places.get('media')).toEqual({ x: 0, y: 0, w: 1, h: 2 });
		expect(leaving(page, small).map(({ id }) => id)).toEqual(['voice']);
		expect(ownPuts({ ...page, swaps: [small] }).map(({ id }) => id)).toEqual(['v']);
	});
});

group('arrange', () => {
	const rects = (takes: string[], ...cols: number[]) =>
		[
			...arrange(
				page,
				takes,
				cols.map((cols, i) => ({ id: `${i}`, cols }))
			).values()
		].map(({ x, y, w, h }) => `${x},${y} ${w}x${h}`);
	it('fills the space that the widgets leave, with the free cells between them', () => {
		expect(rects(['voice', 'media', 'launcher'], 4)).toEqual(['0,0 4x2']);
	});
	it('shares it by what the widgets like', () => {
		expect(rects(['voice', 'media', 'launcher'], 4, 2)).toEqual(['0,0 3x2', '3,0 1x2']);
		expect(rects(['media'], 2, 2)).toEqual(['2,0 1x1', '3,0 1x1']);
	});
	it('uses two places that do not touch', () => {
		expect(rects(['voice', 'mixer'], 1, 1).sort()).toEqual(['0,0 1x2', '7,0 1x2']);
	});
	it('stacks widgets in a narrow place, and leaves out what has no room', () => {
		expect(rects(['mixer'], 1, 1, 1)).toEqual(['7,0 1x1', '7,1 1x1']);
	});
	it('gives nothing without a place', () => {
		expect(rects([], 1)).toEqual([]);
	});
});

group('a change of the page', () => {
	const with_ = saveSwap(page, both);
	it('gives a swap the new space of its widgets', () => {
		// The mixer and the voice widget change places.
		const moved = movePlacements(with_, {
			voice: { x: 7, y: 0, w: 1, h: 2 },
			mixer: { x: 0, y: 0, w: 1, h: 2 }
		});
		const [{ puts }] = moved.swaps!;
		expect(show(moved, moved.swaps!).places.has('mixer')).toBe(true);
		expect(puts).toHaveLength(2);
	});
	it('leaves a swap alone when other widgets move', () => {
		expect(movePlacements(with_, { jp: { x: 4, y: 0, w: 3, h: 1 } }).swaps).toEqual([both]);
	});
	it('forgets a widget that goes', () => {
		expect(removePlacement(with_, 'voice').swaps![0].takes).toEqual(['media', 'launcher']);
	});
	it('changes and removes a swap', () => {
		expect(saveSwap(with_, { ...both, takes: ['jp'] }).swaps).toHaveLength(1);
		expect(removeSwap(with_, 'both').swaps).toEqual([]);
	});
});

group('the widgets that tell', () => {
	const ids = (p: Page) => watchersOf(p, manifests).map(({ id }) => id);
	it('keeps those ready that can come by themselves, or that a swap waits for', () => {
		expect(ids(page)).toEqual(['home-video', 'home-vocab']);
		const other = { ...page, items: [at('jp', 0, 0, 1, 1)], swaps: [swap('voice', ['jp'])] };
		expect(ids(other)).toEqual(['home-video', 'home-vocab', 'home-voice']);
		expect(ids({ ...page, items: [at('video', 0, 0, 1, 1)] })).toEqual(['home-vocab']);
	});
	it('gives them the settings of the same program', () => {
		const jp = { ...at('jp', 0, 0, 1, 1), settings: { code: '1' } };
		const put = newPut([{ ...page, items: [jp] }], page, 'vocab', manifests);
		expect(put).toMatchObject({ id: 'home-vocab', settings: { code: '1' } });
	});
	it('uses one placement in all swaps, and a new one for other widgets', () => {
		const put = { ...at('video', 0, 0, 4, 2), id: 'home-video', settings: { a: 'b' } };
		const with_ = { ...page, swaps: [swap('wow', ['voice'], put)] };
		expect(newPut([with_], with_, 'video', manifests)).toMatchObject({
			...{ id: 'home-video', settings: { a: 'b' } }
		});
		const clock = () => newPut([page], page, 'clock', manifests).id;
		expect(clock()).not.toBe(clock());
	});
});

it('tells what goes on in words', () => {
	expect(describe({ widget: 'video' }, manifests)).toBe('a video plays');
	expect(describe({ widget: 'vocab' }, manifests)).toBe('Vocab has something to show');
	expect(describe({ program: { file: 'a.exe', name: 'Notepad' } }, manifests)).toBe(
		'Notepad is open'
	);
});
