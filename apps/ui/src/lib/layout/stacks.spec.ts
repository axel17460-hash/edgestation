import { expect, it } from 'vitest';
import { addBeside, removeBeside, stackOf } from './stacks';
import type { Page } from './types';

const page: Page = {
	...{ id: 'p', name: 'P', cols: 8, rows: 2 },
	items: [{ id: 'mixer', widget: 'mixer', x: 7, y: 0, w: 1, h: 2 }]
};
const names = (p: Page) => stackOf(p.items[0]).map(({ widget }) => widget);

it('stacks the widgets from top to bottom, the nearest ones beside the widget', () => {
	let next = addBeside(page, 'mixer', 'above', 'clock');
	next = addBeside(next, 'mixer', 'above', 'todo');
	next = addBeside(next, 'mixer', 'below', 'media');
	expect(names(next)).toEqual(['todo', 'clock', 'mixer', 'media']);
	expect(names(removeBeside(next, 'mixer', next.items[0].above![0].id))).toEqual([
		'todo',
		'mixer',
		'media'
	]);
});
