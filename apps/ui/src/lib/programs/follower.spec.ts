import { beforeEach, describe, expect, it } from 'vitest';
import type { Page, PageProgram } from '#lib/layout/types.ts';
import { Follower, type Offer, type Running } from './follower';

const page = (id: string, ...programs: PageProgram[]): Page => ({
	id,
	name: id,
	cols: 4,
	rows: 2,
	items: [],
	programs
});
const program = (name: string, ask = false) => ({ file: `${name}.exe`, name, ask });

const WOW: Running = { pid: 1, file: 'wow.exe' };
const JP: Running = { pid: 2, file: 'jp.exe' };
const CHAT: Running = { pid: 3, file: 'chat.exe' };

let shown: string;
let offer: Offer | undefined;
let follower: Follower;

beforeEach(() => {
	shown = 'home';
	offer = undefined;
	const pages = [
		page('home'),
		page('games', program('wow'), program('launcher')),
		page('japanese', program('jp')),
		page('talk', program('chat', true))
	];
	follower = new Follower({
		pages: () => pages,
		shown: () => shown,
		show: (id) => (shown = id),
		offer: (next) => (offer = next)
	});
});

/** The process `closed` ends, and the others go on. */
function close(closed: Running) {
	const checked = follower.running;
	follower.keep(
		checked,
		checked.filter((process) => process.pid !== closed.pid)
	);
}

describe('a program that turns by itself', () => {
	it('turns to its page, and back when it closes', () => {
		follower.front(WOW);
		expect(shown).toBe('games');
		close(WOW);
		expect(shown).toBe('home');
	});
	it('ignores programs without a page', () => {
		follower.front({ pid: 9, file: 'notepad.exe' });
		expect(shown).toBe('home');
		expect(follower.running).toEqual([]);
	});
	it('turns once, so the user can go to another page and stay there', () => {
		follower.front(WOW);
		shown = 'home';
		follower.front(WOW);
		expect(shown).toBe('home');
		shown = 'talk';
		close(WOW);
		expect(shown).toBe('talk');
	});
	it('turns again when it opens again', () => {
		follower.front(WOW);
		close(WOW);
		follower.front({ ...WOW, pid: 10 });
		expect(shown).toBe('games');
	});
	it('stays open until its last process ends', () => {
		follower.front(WOW);
		follower.front({ ...WOW, pid: 10 });
		close(WOW);
		expect(shown).toBe('games');
		close({ ...WOW, pid: 10 });
		expect(shown).toBe('home');
	});
	it('goes nowhere when it closes if its page was open before', () => {
		shown = 'games';
		follower.front(WOW);
		close(WOW);
		expect(shown).toBe('games');
	});
});

describe('the programs that are open when the Edge starts', () => {
	it('turn to the page of the last used one only', () => {
		follower.start([{ pid: 9, file: 'notepad.exe' }, JP, WOW, { ...JP, pid: 10 }]);
		expect(shown).toBe('japanese');
		expect(follower.running).toHaveLength(3);
		follower.front(WOW);
		expect(shown).toBe('japanese');
	});
	it('go back when they close', () => {
		follower.start([WOW]);
		close(WOW);
		expect(shown).toBe('home');
	});
	it('ask first when they should', () => {
		follower.start([CHAT]);
		expect(shown).toBe('home');
		expect(offer).toEqual({ program: 'chat', page: 'talk' });
	});
});

describe('two programs', () => {
	it('go back one after the other', () => {
		follower.front(WOW);
		follower.front(JP);
		expect(shown).toBe('japanese');
		close(JP);
		expect(shown).toBe('games');
		close(WOW);
		expect(shown).toBe('home');
	});
	it('skip the page of a program that closed first', () => {
		follower.front(WOW);
		follower.front(JP);
		close(WOW);
		expect(shown).toBe('japanese');
		close(JP);
		expect(shown).toBe('home');
	});
	it('share a page until both close', () => {
		const launcher = { pid: 4, file: 'launcher.exe' };
		follower.front(launcher);
		follower.front(WOW);
		close(launcher);
		expect(shown).toBe('games');
		close(WOW);
		expect(shown).toBe('home');
	});
});

describe('a program that asks first', () => {
	it('turns only after a yes, and back when it closes', () => {
		follower.front(CHAT);
		expect(shown).toBe('home');
		expect(offer).toEqual({ program: 'chat', page: 'talk' });
		follower.answer(true);
		expect(offer).toBeUndefined();
		expect(shown).toBe('talk');
		close(CHAT);
		expect(shown).toBe('home');
	});
	it('does not ask again after a no', () => {
		follower.front(CHAT);
		follower.answer(false);
		follower.front(CHAT);
		expect(offer).toBeUndefined();
		expect(shown).toBe('home');
	});
	it('takes the offer away when the program closes', () => {
		follower.front(CHAT);
		close(CHAT);
		expect(offer).toBeUndefined();
	});
	it('takes the offer away when the user turns to the page', () => {
		follower.front(CHAT);
		shown = 'talk';
		follower.turned();
		expect(offer).toBeUndefined();
	});
	it('takes the offer away when a newer program opens', () => {
		follower.front(CHAT);
		follower.front(WOW);
		expect(offer).toBeUndefined();
		expect(shown).toBe('games');
	});
	it('does not ask when its page shows already', () => {
		shown = 'talk';
		follower.front(CHAT);
		expect(offer).toBeUndefined();
	});
});
