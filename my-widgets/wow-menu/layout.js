// How many buttons fit, and how large, for any size of the widget. All in CSS px.
const MIN = 56; // smallest side of a button, for a finger
const GAP = 8;

function look(width, height, names) {
	const font = Math.min(width * 0.15, height * 0.2, 20);
	const labelled = names && font >= 11;
	return {
		font: labelled ? font : 0,
		// The pictures of the game are 60 px wide: much larger and they blur.
		icon: labelled ? Math.min(height * 0.5, width * 0.6, 64) : Math.min(height, width, 112)
	};
}

/** The grid with the largest buttons. Drops the last ones when they get too small. */
export function grid(w, h, count, names) {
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
			return { ...best, count: n, gap: GAP, ...look(best.width, best.height, names) };
		}
	}
}
