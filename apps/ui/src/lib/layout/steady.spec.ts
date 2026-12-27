import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { START_MS, Steady, TOUCH_MS } from './steady';

let shown: string;
let steady: Steady;
const want = (...ids: string[]) => steady.update(new Set(ids));

beforeEach(() => {
	vi.useFakeTimers();
	shown = '';
	steady = new Steady(
		(ids) => (shown = [...ids].sort().join()),
		(id) => (id === 'video' ? 2000 : 20_000)
	);
	want('apps', 'voice');
	vi.advanceTimersByTime(START_MS);
});
afterEach(() => {
	steady.stop();
	vi.useRealTimers();
});

it('shows a widget at once, and takes it away after a while', () => {
	want('apps', 'voice', 'video');
	expect(shown).toBe('apps,video,voice');
	want('apps', 'video');
	vi.advanceTimersByTime(19_999);
	expect(shown).toBe('apps,video,voice');
	vi.advanceTimersByTime(1);
	expect(shown).toBe('apps,video');
});
it('changes nothing for a short pause', () => {
	want('apps');
	vi.advanceTimersByTime(15_000);
	want('apps', 'voice');
	vi.advanceTimersByTime(60_000);
	expect(shown).toBe('apps,voice');
});
it('goes on waiting for one that leaves while another one comes', () => {
	want('apps');
	vi.advanceTimersByTime(15_000);
	want('apps', 'video');
	expect(shown).toBe('apps,video,voice');
	vi.advanceTimersByTime(5000);
	expect(shown).toBe('apps,video');
});
it('changes once when several leave', () => {
	want('apps', 'voice', 'video');
	want('apps');
	vi.advanceTimersByTime(2000);
	expect(shown).toBe('apps');
});
it('waits for the end of a touch', () => {
	steady.touched();
	want('apps', 'voice', 'video');
	vi.advanceTimersByTime(TOUCH_MS - 1);
	expect(shown).toBe('apps,voice');
	steady.touched();
	vi.advanceTimersByTime(TOUCH_MS - 1);
	expect(shown).toBe('apps,voice');
	vi.advanceTimersByTime(1);
	expect(shown).toBe('apps,video,voice');
});
it('keeps the layout while it is locked, then follows at once', () => {
	steady.lock(['apps', 'voice']);
	want('apps', 'video');
	vi.advanceTimersByTime(60_000);
	expect(shown).toBe('apps,voice');
	steady.lock(undefined);
	expect(shown).toBe('apps,video');
});
it('does not wait just after the start', () => {
	const late = new Steady(
		(ids) => (shown = [...ids].join()),
		() => 20_000
	);
	late.update(new Set(['apps', 'voice']));
	late.update(new Set(['apps']));
	expect(shown).toBe('apps');
	late.stop();
});
