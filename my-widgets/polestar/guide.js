// The guide as the Edge Polestar addon wrote it: one text for each line, its fields split by "|".
const STRING = /"((?:[^"\\]|\\.)*)"/g;

const number = (text) => (text ? Number(text) : null);

function goalOf([type, status, text, cur, max, note, map, x, y, item, optional, spots]) {
	return {
		type,
		text,
		note,
		done: status === 'done',
		skipped: status === 'skipped',
		optional: optional === '1',
		cur: number(cur),
		max: number(max),
		item: number(item),
		map: number(map),
		x: number(x),
		y: number(y),
		spots: spots ? spots.split(';').map((spot) => spot.split(',').map(Number)) : []
	};
}

/** `{ who, time, title, total, live, steps, along, zones }`, or null when the addon left nothing yet. */
export function parse(text) {
	const start = /\["polestar"\]\s*=\s*\{/.exec(text ?? '');
	if (!start) return null;
	// The texts hold no line that is only a brace, so the first one closes the list.
	const from = start.index + start[0].length;
	const end = text.slice(from).search(/^\s*\}/m);
	const body = text.slice(from, end < 0 ? undefined : from + end);
	const guide = { who: '', time: 0, title: '', total: 0, live: 0, steps: [], along: [], zones: {} };
	let goals = null;
	for (const [, raw] of body.matchAll(STRING)) {
		const [kind, ...fields] = raw.replace(/\\(.)/g, '$1').split('|');
		if (kind === 'H') {
			const [version, who, time, title, , total] = fields;
			if (version !== '1') return null;
			Object.assign(guide, { who, time: Number(time) || 0, title, total: Number(total) || 0 });
		} else if (kind === 'S') {
			const [n, status, title, note, travel] = fields;
			goals = [];
			if (status === 'live') guide.live = guide.steps.length;
			guide.steps.push({ number: Number(n), done: status === 'done', title, note, travel, goals });
		} else if (kind === 'A') goals = guide.along;
		else if (kind === 'G') goals?.push(goalOf(fields));
		else if (kind === 'Z') guide.zones[fields[0]] = fields[1];
	}
	// Finished: every step that is left was done.
	if (guide.steps.length && !guide.steps.some(({ done }) => !done)) guide.finished = true;
	return guide.time ? guide : null;
}
