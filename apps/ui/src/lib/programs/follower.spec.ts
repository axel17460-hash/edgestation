import { beforeEach, expect, it } from 'vitest';
import type { Page } from '#lib/layout/types.ts';
import { Follower } from './follower';

const page = (id: string, files: string[] = [], moments: string[] = []): Page => ({
	...{ id, name: id, cols: 16, rows: 4, items: [], moments },
	programs: files.map((file) => ({ file, name: file }))
});
const WOW = 'program:wow.exe';
const VIDEO = 'widget:video';

let pages: Page[];
let shown: string;
let follower: Follower;
const go = (id: string) => {
	shown = id;
	follower.turned();
};
beforeEach(() => {
	pages = [
		page('home'),
		page('other'),
		page('wow', ['wow.exe']),
		page('video', [], ['video']),
		page('both', ['wow.exe'], ['video'])
	];
	follower = new Follower({ pages: () => pages, shown: () => shown, show: go });
	go('home');
});

it('turns to the page of what starts, and back when it ends', () => {
	follower.update([WOW]);
	expect(shown).toBe('wow');
	follower.update([VIDEO, WOW]);
	expect(shown).toBe('both');
	follower.update([WOW]);
	expect(shown).toBe('wow');
	follower.update([]);
	expect(shown).toBe('home');
});
it('goes back to the page where the user was', () => {
	go('other');
	follower.update([WOW]);
	follower.update([]);
	expect(shown).toBe('other');
});
it('leaves a user alone who went to another page', () => {
	follower.update([VIDEO, WOW]);
	go('other');
	follower.update([WOW]);
	expect(shown).toBe('other');
	follower.update([]);
	expect(shown).toBe('other');
});
it('turns again when the next thing starts', () => {
	follower.update([WOW]);
	go('other');
	follower.update([VIDEO, WOW]);
	expect(shown).toBe('both');
	follower.update([]);
	expect(shown).toBe('other');
});
it('goes back from a page that the user made while its program was open', () => {
	pages = [page('home')];
	follower.update([WOW]);
	pages = [page('home'), page('wow', ['wow.exe'])];
	follower.changed();
	expect(shown).toBe('home');
	go('wow');
	follower.update([]);
	expect(shown).toBe('home');
});
it('turns no page while it is held', () => {
	follower.hold();
	follower.update([WOW]);
	expect(shown).toBe('home');
	follower.release();
	expect(shown).toBe('wow');
});
it('stays where the user is after a hold in which nothing started', () => {
	follower.update([WOW]);
	go('home');
	follower.hold();
	follower.release();
	expect(shown).toBe('home');
	follower.hold();
	follower.release(true);
	expect(shown).toBe('wow');
});
it('leaves the page of something that ended during a hold, when asked to follow at once', () => {
	follower.update([WOW]);
	follower.hold();
	follower.update([]);
	follower.release(true);
	expect(shown).toBe('home');
});
it('goes to a page that is still there', () => {
	go('other');
	follower.update([WOW]);
	pages = pages.filter(({ id }) => id !== 'other');
	follower.update([]);
	expect(shown).toBe('home');
});
