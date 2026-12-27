import { expect, it } from 'vitest';
import type { Page, Placement } from '#lib/layout/types.ts';
import type { WidgetManifest } from '#lib/widgets/types.ts';
import { SwapDraft } from './swap-draft.svelte';

const at = (id: string, x: number, w: number): Placement => ({
	...{ id, widget: id, x, y: 0, w, h: 2 }
});
const page: Page = {
	...{ id: 'home', name: 'Home', cols: 8, rows: 2 },
	items: [at('voice', 0, 2), at('media', 2, 2), at('jp', 4, 4)]
};
const manifests = new Map<string, Partial<WidgetManifest>>([
	['clock', { size: { w: 2, h: 1 } }],
	['video', { idle: true, adapt: { arrives: true, ratio: 1.778 } }],
	['voice', {}],
	['media', {}],
	['jp', {}]
]);
const source = {
	...{ pages: () => [page], page: () => page, manifests: () => manifests },
	name: (id: string) => id
};
const puts = (draft: SwapDraft) =>
	draft.puts.map(({ widget, x, w }) => `${widget} ${x}+${w}`).join(', ');

it('needs all three choices, and preselects the widget that tells', () => {
	const draft = new SwapDraft(source);
	draft.toggle('voice');
	draft.toggle('media');
	expect(draft.swap).toBeUndefined();
	draft.setWhen({ widget: 'video' });
	expect(puts(draft)).toBe('video 0+4');
	expect(draft.shown.map(({ id }) => id)).toEqual(['jp', 'home-video']);
	draft.pick('clock');
	expect(puts(draft)).toBe('video 0+3, clock 3+1');
	const [saved] = draft.saved();
	expect(saved.swaps).toMatchObject([{ when: { widget: 'video' }, takes: ['voice', 'media'] }]);
});

it('starts from the moment on the Edge', () => {
	const draft = new SwapDraft(source, { when: { widget: 'video' } });
	expect(draft.shown).toEqual(draft.asIs);
	draft.toggle('jp');
	expect(puts(draft)).toBe('video 4+4');
});

it('keeps the picks of the user for another moment', () => {
	const draft = new SwapDraft(source, { when: { widget: 'video' } });
	draft.toggle('jp');
	draft.pick('clock');
	draft.pick('video');
	draft.setWhen({ program: { file: 'wow.exe', name: 'WoW' } });
	expect(puts(draft)).toBe('clock 4+4');
});

it('lets a widget of the page move, and takes it back when it stays', () => {
	const draft = new SwapDraft(source, { when: { program: { file: 'wow.exe', name: 'WoW' } } });
	draft.toggle('jp');
	draft.pick('jp');
	draft.pick('clock');
	expect(puts(draft)).toBe('jp 4+2, clock 6+2');
	draft.toggle('jp');
	expect(draft.puts).toEqual([]);
});

it('moves the line between two widgets, one column of each stays', () => {
	const draft = new SwapDraft(source, { when: { widget: 'video' } });
	draft.toggle('voice');
	draft.toggle('media');
	draft.pick('clock');
	const move = draft.moveLine('home-video');
	move(-1);
	expect(puts(draft)).toBe('video 0+2, clock 2+2');
	move(5);
	expect(puts(draft)).toBe('video 0+3, clock 3+1');
	expect(draft.next('home-video')?.widget).toBe('clock');
});

it('changes a swap that is there', () => {
	const old = {
		...{ id: 's', when: { widget: 'video' }, takes: ['jp'] },
		puts: [{ ...at('v', 4, 4), widget: 'video' }]
	};
	const draft = new SwapDraft(source, old);
	expect(draft.old).toBe(true);
	expect(draft.swap).toEqual(old);
});
