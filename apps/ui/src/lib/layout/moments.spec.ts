import { expect, it } from 'vitest';
import { claim, linksName, linksText, pick, present, toggleComing } from './moments';
import type { Page } from './types';

const program = (file: string) => ({ file, name: file.toUpperCase() });
const page = (id: string, files: string[] = [], moments: string[] = []): Page => ({
	...{ id, name: id, cols: 16, rows: 4, items: [], moments },
	programs: files.map(program)
});
const manifests = new Map([['video', { name: 'Floating video', adapt: { name: 'Video' } }]]);
const picked = (pages: Page[], ...on: string[]) => pick(pages, on)?.id;

const PAGES = [
	page('home'),
	page('games', ['wow', 'deadlock']),
	page('video', [], ['video']),
	page('call', [], ['call']),
	page('both', ['wow'], ['video'])
];

it('picks no page when nothing goes on', () => {
	expect(picked(PAGES)).toBeUndefined();
	expect(picked(PAGES, 'program:notepad')).toBeUndefined();
});
it('picks a page for each of its programs', () => {
	expect(picked(PAGES, 'program:wow')).toBe('games');
	expect(picked(PAGES, 'program:deadlock')).toBe('games');
});
it('picks the page for the most of what goes on', () => {
	expect(picked(PAGES, 'program:wow', 'widget:video')).toBe('both');
	expect(picked(PAGES, 'widget:call', 'program:wow', 'widget:video')).toBe('both');
});
it('picks the page of the last thing that started', () => {
	expect(picked(PAGES, 'widget:call', 'widget:video')).toBe('call');
	expect(picked(PAGES, 'widget:video', 'widget:call')).toBe('video');
	expect(picked(PAGES, 'program:deadlock', 'widget:call')).toBe('games');
});

it('gives the space of a widget that waits to the one on its left', () => {
	const item = (id: string, x: number, comes = false) => ({
		...{ id, widget: id, x, y: 0, w: 4, h: 4, ...(comes && { comesAndGoes: true as const }) }
	});
	const home = { ...page('home'), items: [item('a', 0), item('call', 4, true), item('b', 8)] };
	const calls = new Map([['call', { idle: true }]]);
	expect(present(home, [], calls).items).toMatchObject([
		{ id: 'a', x: 0, w: 8 },
		{ id: 'b', x: 8, w: 4 }
	]);
	expect(present(home, ['widget:call'], calls)).toBe(home);
	// Without one on its left, the one on its right gets it.
	const first = { ...home, items: [item('call', 0, true), item('a', 4)] };
	expect(present(first, [], calls).items).toMatchObject([{ id: 'a', x: 0, w: 8 }]);
});
it('lets a widget come and go when its manifest says so, unless the user does not', () => {
	const calls = new Map([['call', { idle: true, adapt: { comesAndGoes: true } }]]);
	const call = { id: 'c', widget: 'call', x: 0, y: 0, w: 4, h: 4 };
	const home = { ...page('home'), items: [call] };
	expect(present(home, [], calls).items).toEqual([]);
	const kept = { ...home, items: toggleComing(home.items, 'c', calls) };
	expect(kept.items[0].comesAndGoes).toBe(false);
	expect(present(kept, [], calls)).toBe(kept);
});

it('takes a program away from the other page for the same moments', () => {
	const next = claim([...PAGES, page('new', ['wow'])], 'new');
	expect(next[1].programs).toEqual([program('deadlock')]);
	expect(next[4]).toBe(PAGES[4]);
	expect(next[5].programs).toEqual([program('wow')]);
});
it('takes a moment away from the page that has only it', () => {
	const next = claim([...PAGES, page('new', [], ['video'])], 'new');
	expect(next[2].moments).toEqual([]);
	expect(next[4]).toBe(PAGES[4]);
});
it('gives a page without links lists of its own', () => {
	const bare = { id: 'a', name: 'a', cols: 1, rows: 1, items: [] };
	expect(claim([bare], 'a')).toEqual([{ ...bare, programs: [], moments: [] }]);
});

it('tells what brings a page', () => {
	expect(linksText(page('a', ['wow', 'deadlock'], ['video']), manifests)).toBe(
		'WOW or DEADLOCK, with Video'
	);
	expect(linksText(page('a', ['wow'], ['video']), manifests)).toBe('WOW and Video');
	expect(linksText(page('a'), manifests)).toBe('');
	expect(linksName(page('a', ['wow'], ['video']), manifests)).toBe('WOW + Video');
});
