// How many buttons fit, and how large, for any size of the widget. All in CSS px.
const MIN = 56; // smallest side of a button, for a finger
const GAP = 8;

function look(width, height) {
	const font = Math.min(width * 0.15, height * 0.2, 20);
	const labelled = font >= 11;
	return {
		font: labelled ? font : 0,
		icon: Math.min(labelled ? height * 0.42 : height * 0.55, width * 0.5, 64)
	};
}

/** The menus alone: the grid with the largest buttons. Drops the last ones when they get too small. */
export function grid(w, h, count) {
	const pad = 2 * GAP;
	for (let n = count; ; n--) {
		let best = null;
		for (let cols = 1; cols <= n; cols++) {
			const rows = Math.ceil(n / cols);
			const width = (w - pad - (cols - 1) * GAP) / cols;
			const height = (h - pad - (rows - 1) * GAP) / rows;
			// Labels are wide, so a button a little wider than tall is worth as much as a square one.
			const side = Math.min(width / 1.15, height) - (cols * rows - n) * 0.5;
			if (!best || side > best.side) best = { side, cols, rows, width, height };
		}
		if (Math.min(best.width, best.height) >= MIN || n === 1) {
			return { ...best, count: n, gap: GAP, ...look(best.width, best.height) };
		}
	}
}

/** The menus beside YouTube, or under it when the widget is tall: the thinnest strip that holds them. */
export function rail(w, h, count, tall) {
	const length = (tall ? w : h) - 2 * GAP;
	const fits = (lines, n) => {
		const each = Math.ceil(n / lines);
		return { each, long: (length - (each - 1) * GAP) / each };
	};
	let n = count;
	let lines = 1;
	const least = tall ? 72 : MIN; // under it, room for the labels
	while (lines < 3 && fits(lines, n).long < least) lines++;
	while (n > 1 && fits(lines, n).long < MIN) n--;
	const { each, long } = fits(lines, n);
	const thick = Math.min(Math.max(long, tall ? 64 : 80), 104);
	return {
		count: n,
		gap: GAP,
		cols: tall ? each : lines,
		rows: tall ? lines : each,
		size: lines * thick + (lines - 1) * GAP + 2 * GAP,
		...(tall ? look(long, thick) : look(thick, long))
	};
}
