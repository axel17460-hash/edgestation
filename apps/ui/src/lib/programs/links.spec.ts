import { expect, it } from 'vitest';
import type { Page } from '#lib/layout/types.ts';
import { linkOf, linkProgram, unlinkProgram } from './links';

const page = (id: string): Page => ({ id, name: id, cols: 4, rows: 2, items: [] });
const wow = { file: 'wow.exe', name: 'World of Warcraft' };

it('finds the page of a program', () => {
	const pages = linkProgram([page('home'), page('games')], 'games', wow);
	expect(linkOf(pages, 'wow.exe')).toMatchObject({ page: { id: 'games' }, program: wow });
	expect(linkOf(pages, 'other.exe')).toBeUndefined();
});

it('moves a program that another page has', () => {
	const pages = linkProgram(linkProgram([page('a'), page('b')], 'a', wow), 'b', wow);
	expect(pages.map((p) => p.programs)).toEqual([[], [wow]]);
});

it('changes a link in place', () => {
	const jp = { file: 'jptrad.exe', name: 'JP Trad' };
	const both = linkProgram(linkProgram([page('a')], 'a', wow), 'a', jp);
	const pages = linkProgram(both, 'a', { ...wow, ask: true });
	expect(pages[0].programs).toEqual([{ ...wow, ask: true }, jp]);
});

it('unlinks a program and leaves the other pages as they are', () => {
	const before = linkProgram([page('a'), page('b')], 'a', wow);
	const pages = unlinkProgram(before, 'a', 'wow.exe');
	expect(pages[0].programs).toEqual([]);
	expect(pages[1]).toBe(before[1]);
});
