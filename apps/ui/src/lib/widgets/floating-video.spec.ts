import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flush } from '#lib/test-helpers.ts';
import { holdFloatingVideo } from './floating-video';
import { layoutChanged, overlay, setMoving } from './webview/motion';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => {}) }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock('#lib/tauri/events.ts', () => ({
	cleanupOf: (listening: Promise<() => void>) => () => void listening.then((off) => off())
}));

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const element = (rect: ReturnType<typeof box>, role?: string) =>
	({
		checkVisibility: () => true,
		getAttribute: () => role,
		getBoundingClientRect: () => ({
			...rect,
			left: rect.x,
			top: rect.y,
			right: rect.x + rect.width,
			bottom: rect.y + rect.height
		})
	}) as unknown as HTMLElement;
const card = box(10, 10, 400, 300);
const nextPage = box(1010, 10, 400, 300);

/** The host tells that a video is open or not. */
const host = (open: boolean) => {
	const [, handler] = vi.mocked(listen).mock.lastCall!;
	handler({ event: '', id: 0, payload: open });
	return flush();
};
const calls = () => vi.mocked(invoke).mock.calls.map(([command, args]) => [command, args]);
const place = (bounds: unknown) => ['floating_video_place', { bounds }];
const watch = (on: boolean) => ['floating_video_watch', { on }];

let leave: (() => void)[] = [];
const hold = async (rect: ReturnType<typeof box>) => {
	const report = vi.fn();
	const stop = holdFloatingVideo(element(rect), report, vi.fn());
	leave.push(stop);
	await flush();
	return { report, stop };
};

beforeEach(() => {
	vi.stubGlobal('innerWidth', 1000);
	vi.stubGlobal('innerHeight', 400);
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	vi.mocked(invoke).mockClear();
});
afterEach(async () => {
	setMoving(false);
	leave.forEach((stop) => stop());
	leave = [];
	await flush();
});

it('puts a video that opens over the card, and tells the widget', async () => {
	const { report } = await hold(card);
	await host(false);
	expect(calls()).toEqual([watch(true)]);
	await host(true);
	expect(calls().slice(1)).toEqual([place(card)]);
	expect(report.mock.calls).toEqual([[false], [true]]);
});

it('hides the video while the pages move and while a question covers it', async () => {
	await hold(card);
	await host(true);
	vi.mocked(invoke).mockClear();
	setMoving(true);
	setMoving(false);
	const answered = overlay(element(box(300, 0, 400, 100), 'alertdialog'));
	answered();
	const badge = overlay(element(box(300, 0, 400, 100)));
	badge();
	await flush();
	expect(calls()).toEqual([null, card, null, card, card, card].map(place));
});

it('gives the video to the widget that is on screen', async () => {
	await hold(nextPage);
	const { report, stop } = await hold(card);
	await host(true);
	expect(calls().at(-1)).toEqual(place(card));
	expect(report).toHaveBeenLastCalledWith(true);
	stop();
	await flush();
	expect(calls().at(-1)).toEqual(place(null));
});

it('stops the watch with the last widget, and moves nothing after that', async () => {
	const { stop } = await hold(card);
	await host(true);
	stop();
	layoutChanged();
	await flush();
	expect(calls().at(-1)).toEqual(watch(false));
});
