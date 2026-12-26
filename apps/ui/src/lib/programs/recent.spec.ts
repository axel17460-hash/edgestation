import { beforeEach, expect, it, vi } from 'vitest';
import type { Running } from './follower';
import { Recent } from './recent';

const WOW: Running = { pid: 1, file: 'wow.exe' };
const JP: Running = { pid: 2, file: 'jp.exe' };

const onchange = vi.fn<(files: string[]) => void>();
let recent: Recent;
beforeEach(() => {
	onchange.mockClear();
	recent = new Recent(onchange);
});

it('puts the program in front first', () => {
	recent.front(WOW);
	recent.front(JP);
	expect(onchange).toHaveBeenLastCalledWith(['jp.exe', 'wow.exe']);
	recent.front(WOW);
	expect(onchange).toHaveBeenLastCalledWith(['wow.exe', 'jp.exe']);
});

it('tells nothing when the first program comes to the front again', () => {
	recent.front(WOW);
	recent.front({ ...WOW, pid: 3 });
	expect(onchange).toHaveBeenCalledTimes(1);
	expect(recent.running.map((process) => process.pid)).toEqual([1, 3]);
});

it('adds the programs that were open before, behind the known ones', () => {
	recent.front(JP);
	recent.add([WOW, { ...JP, pid: 4 }, { ...WOW, pid: 3 }]);
	expect(onchange).toHaveBeenLastCalledWith(['jp.exe', 'wow.exe']);
	expect(recent.running.map((process) => process.pid)).toEqual([2, 4, 1, 3]);
});

it('drops a program when its last process ends', () => {
	recent.front(WOW);
	recent.front({ ...WOW, pid: 3 });
	recent.front(JP);
	recent.keep(recent.running, [JP, WOW]);
	expect(onchange).toHaveBeenLastCalledWith(['jp.exe', 'wow.exe']);
	recent.keep(recent.running, [JP]);
	expect(onchange).toHaveBeenLastCalledWith(['jp.exe']);
});
