import { describe, expect, it } from 'vitest';
import type { WidgetManifest } from '#lib/widgets/types.ts';
import { AREA } from './areas';
import { changeOf, placeLabel, programsOf, tellersOf, whyOf } from './explain';
import { pictureCols, simulate, type WhatIf } from './plan';
import type { Page, Placement, Rect } from './types';

const size = (w: number, h: number) => ({ w, h });
const manifests = new Map<string, Partial<WidgetManifest>>(
	Object.entries({
		call: { idle: true, size: size(2, 2), adapt: { least: size(1, 2), when: 'Discord call' } },
		music: { size: size(2, 1), adapt: { live: 'media' as const, when: 'Music' } },
		keys: { size: size(2, 1) },
		words: { size: size(4, 1) },
		mixer: { size: size(3, 1), adapt: { least: size(1, 1) } },
		game: { size: size(2, 2) },
		video: { idle: true, size: size(4, 2), adapt: { ratio: 1.778, arrives: true } },
		subtitles: {
			idle: true,
			size: size(2, 2),
			adapt: { least: size(2, 2), best: size(3, 2), arrives: true, replaces: ['words'] }
		}
	}).map(([id, manifest]) => [id, { id, name: id, ...manifest }])
);
const at = (id: string, x: number, y: number, w: number, h: number): Placement => ({
	...{ id, widget: id, x, y, w, h }
});
const cell: Rect = { x: 0, y: 0, w: 1, h: 1 };
const wow = { file: 'wow.exe', name: 'World of Warcraft' };
const page: Page = {
	...{ id: 'home', name: 'Home', cols: 8, rows: 2 },
	items: [
		at('call', 0, 0, 2, 2),
		at('music', 2, 0, 2, 1),
		at('keys', 2, 1, 2, 1),
		at('words', 4, 0, 3, 2),
		{
			...at('area', 7, 0, 1, 2),
			widget: AREA,
			contexts: [
				{ ...cell, id: 'game', widget: 'game', program: wow },
				{ ...cell, id: 'mixer', widget: 'mixer' }
			]
		}
	]
};
const cols = (ratio: number) => pictureCols(page, ratio, 2560, 720);
const view = (news: string[] = [], programs: string[] = [], of = page) =>
	simulate(of, manifests, { news: new Set(news), programs } satisfies WhatIf, cols);
/** The widgets that show, each with its columns. */
const shown = (...args: Parameters<typeof view>) => {
	const { places, widgets } = view(...args);
	return Object.fromEntries(
		Object.entries(places).map(([id, { x, y, w, h }]) => [widgets[id], `${x},${y} ${w}x${h}`])
	);
};
const name = (id: string) => id;
const why = (id: string, v: ReturnType<typeof view>, of = page) =>
	whyOf(
		of,
		of.items.find((item) => item.id === id)!,
		v,
		manifests,
		name
	);

describe('what if', () => {
	it('shows a page with nothing going on without those that have nothing to show', () => {
		expect(shown()).toEqual({ keys: '0,0 2x2', words: '2,0 5x2', mixer: '7,0 1x2' });
	});
	it('changes nothing for a program that no widget is for', () => {
		expect(shown(['call'], ['deadlock.exe'])).toEqual(shown(['call']));
		expect(shown(['call'])).toMatchObject({ call: '0,0 2x2' });
	});
	it('keeps the usual words beside a video without subtitles', () => {
		expect(shown(['video'])).toMatchObject({ video: '3,0 4x2', words: '0,0 3x2' });
	});
	it('brings the subtitles and the widget of the program', () => {
		expect(shown(['video', 'subtitles'], ['wow.exe'])).toEqual({
			subtitles: '0,0 3x2',
			video: '3,0 4x2',
			game: '7,0 1x1',
			keys: '7,1 1x1'
		});
	});
	it('is the layout of the user on a page that does not adapt', () => {
		const still = { ...page, adapts: false };
		expect(shown(['video'], ['wow.exe'], still)).toEqual({
			...{ call: '0,0 2x2', music: '2,0 2x1', keys: '2,1 2x1', words: '4,0 3x2' },
			game: '7,0 1x2'
		});
	});
	it('keeps what the user set to be always there', () => {
		const kept: Page = { ...page, spaces: { call: 'keep' } };
		expect(shown([], [], kept)).toMatchObject({ call: '0,0 2x2' });
		expect(why('call', view([], [], kept), kept)).toBe('Here because you set it to Always there.');
	});
});

describe('the words', () => {
	it('tell why a widget is there or not', () => {
		const v = view(['video', 'subtitles'], ['wow.exe']);
		expect(why('area', v)).toBe(
			'Here because World of Warcraft is open. The rest of the time, this place has mixer.'
		);
		expect(why('words', v)).toBe('subtitles took its place.');
		expect(why('call', v)).toBe('Comes when it has something to show (Discord call).');
		expect(why('keys', v)).toBe('Smaller than in your layout, to make room for what goes on.');
		expect(why('call', view(['call']))).toBe(
			'Here because it has something to show (Discord call).'
		);
	});
	it('tell why the Edge does not look like the layout', () => {
		const change = (v: ReturnType<typeof view>, of = page) => changeOf(of, v, manifests, name);
		expect(change(view())).toBe(
			'The Edge looks different right now: call and music have nothing to show, so the others use the room.'
		);
		expect(change(view(['video']))).toBe(
			'The Edge looks different right now, to make room for video.'
		);
		const still = { ...page, adapts: false };
		expect(change(view(['video'], [], still), still)).toBeUndefined();
	});
	it('list what can change the page', () => {
		expect([...programsOf(page)]).toEqual([['wow.exe', 'World of Warcraft']]);
		expect(tellersOf(page, manifests)).toEqual(['call', 'music', 'video', 'subtitles']);
		expect(tellersOf({ ...page, adapts: false }, manifests)).toEqual([]);
	});
	it('name a place after its usual widget', () => {
		expect(placeLabel(page.items[4], name)).toEqual({
			...{ widget: 'mixer', name: 'mixer', note: 'or game with World of Warcraft' }
		});
	});
});
